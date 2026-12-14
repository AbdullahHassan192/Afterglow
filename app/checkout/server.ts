import "server-only";

import Stripe from "stripe";
import { requestAnalytics } from "../analytics/server";
import { scheduleAnalyticsDrain } from "../analytics/outbox";
import { guestDatabase, GuestError } from "../guest/server";
import { isUUID } from "../guest/shared";
import { weddingEdition, type CheckoutState } from "./offer";

type Database = ReturnType<typeof guestDatabase>;
type Order = {
  id: string;
  wedding_id: string;
  owner_id: string;
  session_id: string | null;
  return_origin: string;
  expires_at: number;
};

const orderColumns = "id,wedding_id,owner_id,session_id,return_origin,expires_at";

export function stripeSettings() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const live = process.env.STRIPE_PAYMENT_MODE === "live";
  const keyPattern = live ? /^(sk|rk|rkcs)_live_\w+$/ : /^(sk|rk|rkcs)_test_\w+$/;
  if (!key || !keyPattern.test(key) || !secret?.startsWith("whsec_")) return null;

  try {
    const url = new URL(process.env.STRIPE_CHECKOUT_ORIGIN ?? "");
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && (live || !local || url.protocol !== "http:")) return null;
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return { key, secret, origin: url.origin, live };
  } catch {
    return null;
  }
}

export function stripeClient(key: string) {
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 2 });
}

async function readOrder(db: Database, column: "wedding_id" | "session_id", value: string) {
  const { data, error } = await db.from("wedding_checkout").select(orderColumns)
    .eq(column, value).maybeSingle<Order>();
  if (error) throw error;
  return data;
}

async function readWeddingAccess(db: Database, wedding: string, owner: string) {
  const { data, error } = await db.from("weddings").select("access_level")
    .eq("id", wedding).eq("owner_id", owner).maybeSingle();
  if (error) throw error;
  if (!data) throw new GuestError("This wedding isn't available to this account.", 404);
  return data.access_level;
}

export async function fulfillCheckout(db: Database, stripe: Stripe, order: Order, session: Stripe.Checkout.Session, live = false) {
  if (session.payment_status !== "paid" || session.status !== "complete") return false;

  const offer = weddingEdition;
  if (session.livemode !== live || session.mode !== "payment" || session.id !== order.session_id ||
    session.client_reference_id !== order.id || session.metadata?.wedding_id !== order.wedding_id ||
    session.metadata?.owner_id !== order.owner_id || session.metadata?.offer !== offer.code ||
    session.currency !== offer.currency || session.amount_subtotal !== offer.amount || session.amount_total !== offer.amount) {
    throw new Error("Paid Stripe session did not match its Guestpaper order.");
  }

  const lines = await stripe.checkout.sessions.listLineItems(session.id, {
    limit: 2, expand: ["data.price.product"],
  });
  const item = lines.data[0];
  const price = item?.price;
  const product = price?.product;
  if (lines.has_more || lines.data.length !== 1 || item.quantity !== 1 || item.amount_total !== offer.amount ||
    price?.type !== "one_time" || price.currency !== offer.currency || price.unit_amount !== offer.amount ||
    !product || typeof product === "string" || product.deleted || product.name !== offer.name ||
    product.metadata.offer !== offer.code) {
    throw new Error("Paid Stripe session did not contain the Wedding Edition.");
  }

  const { error } = await db.rpc("activate_wedding_edition", {
    p_wedding: order.wedding_id, p_owner: order.owner_id, p_reference: session.id,
  });
  if (error) throw error;
  scheduleAnalyticsDrain(db);
  return true;
}

export async function fulfillStripeEvent(stripe: Stripe, sessionId: string, live = false) {
  const pattern = live ? /^cs_live_[a-zA-Z0-9]+$/ : /^cs_test_[a-zA-Z0-9]+$/;
  if (!pattern.test(sessionId)) return;
  const db = guestDatabase();
  const order = await readOrder(db, "session_id", sessionId);
  if (order) await fulfillCheckout(db, stripe, order, await stripe.checkout.sessions.retrieve(sessionId), live);
}

async function createStripeSession(db: Database, stripe: Stripe, order: Order, measurement: ReturnType<typeof requestAnalytics>, live: boolean) {
  const offer = weddingEdition;
  const checkout = order.return_origin + "/checkout?wedding=" + order.wedding_id;
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    allowed_payment_method_types: ["card"],
    adaptive_pricing: { enabled: false },
    line_items: [{
      quantity: 1,
      price_data: {
        currency: offer.currency,
        unit_amount: offer.amount,
        product_data: { name: offer.name, metadata: { offer: offer.code } },
      },
    }],
    client_reference_id: order.id,
    metadata: { wedding_id: order.wedding_id, owner_id: order.owner_id, offer: offer.code },
    expires_at: order.expires_at,
    success_url: checkout + "&result=returned",
    cancel_url: checkout + "&result=cancelled",
  }, { idempotencyKey: "guestpaper-checkout-" + order.id });

  if (session.livemode !== live || !session.id.startsWith(live ? "cs_live_" : "cs_test_"))
    throw new Error("Stripe returned a session for a different payment mode.");
  const storeSession = (properties: Record<string, string>) => db.from("wedding_checkout").update({ session_id: session.id, ...properties })
    .eq("id", order.id).is("session_id", null).select("id").maybeSingle();
  let result = await storeSession(measurement ? {
    analytics_browser_id: measurement.browserId, analytics_visit_id: measurement.visitId,
    analytics_environment: measurement.settings.environment,
  } : {});
  if (measurement && result.error?.code === "PGRST204") result = await storeSession({});
  const { data, error } = result;
  if (!error && !data && (await readOrder(db, "session_id", session.id))?.id === order.id) return session;
  if (error || !data) throw error ?? new Error("Could not save Stripe session.");
  if (measurement) scheduleAnalyticsDrain(db);
  return session;
}

export async function weddingCheckout(request: Request): Promise<{ state: CheckoutState; url?: string }> {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw new GuestError("Sign in to open checkout.", 401);

  const input = await request.json().catch(() => null);
  const wedding = input?.weddingId;
  const action = input?.action;
  if (!isUUID(wedding) || (action !== "start" && action !== "status")) {
    throw new GuestError("Open checkout for a saved wedding.", 400);
  }

  const db = guestDatabase();
  const { data: { user }, error: authError } = await db.auth.getUser(token);
  if (authError || !user) throw new GuestError("Sign in again to open checkout.", 401);
  const access = await readWeddingAccess(db, wedding, user.id);
  if (access === "paid") return { state: "paid" };

  const settings = stripeSettings();
  if (!settings) return { state: "unavailable" };

  const { live } = settings;
  const stripe = stripeClient(settings.key);
  let order = await readOrder(db, "wedding_id", wedding);
  if (order && order.owner_id !== user.id) throw new Error("Checkout owner mismatch.");

  async function sessionState(current: Order, session: Stripe.Checkout.Session) {
    if (await fulfillCheckout(db, stripe, current, session, live)) return { state: "paid" as const };
    if (session.status === "complete") return { state: "pending" as const };
    return { state: "ready" as const };
  }

  let expiredSession: string | null = null;
  if (!live && order?.session_id?.startsWith("cs_live_")) return { state: "unavailable" };
  if (live && order?.session_id?.startsWith("cs_test_")) expiredSession = order.session_id;
  else if (order?.session_id) {
    const session = await stripe.checkout.sessions.retrieve(order.session_id);
    const result = await sessionState(order, session);
    if (result.state !== "ready" || action === "status") return result;
    if (session.status === "open" && session.url) return { state: "ready", url: session.url };
    if (session.status !== "expired") throw new Error("Stripe Checkout is unavailable.");
    expiredSession = session.id;
  }
  if (action === "status") return { state: "ready" };

  const { data, error } = await db.rpc("reserve_wedding_checkout", {
    p_wedding: wedding, p_owner: user.id, p_origin: settings.origin, p_expired_session: expiredSession,
  });
  if (error) throw error;
  order = data as Order | null;
  if (!order) {
    if (await readWeddingAccess(db, wedding, user.id) === "paid") return { state: "paid" };
    throw new Error("Could not reserve Stripe Checkout.");
  }
  const session = order.session_id
    ? await stripe.checkout.sessions.retrieve(order.session_id)
    : await createStripeSession(db, stripe, order, requestAnalytics(request), live);
  if (session.status === "open" && session.url) return { state: "ready", url: session.url };
  return sessionState({ ...order, session_id: session.id }, session);
}
