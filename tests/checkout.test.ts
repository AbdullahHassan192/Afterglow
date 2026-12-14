import Stripe from "stripe";
import { afterEach, expect, test, vi } from "vitest";
import { POST as webhook } from "../app/api/stripe/webhook/route";
import { fulfillCheckout, stripeSettings } from "../app/checkout/server";

vi.mock("server-only", () => ({}));

const order = {
  id: "order",
  wedding_id: "wedding",
  owner_id: "owner",
  session_id: "cs_test_guestpaper",
  return_origin: "http://127.0.0.1:3000",
  expires_at: 0,
};
const paidSession = {
  id: order.session_id,
  livemode: false,
  mode: "payment",
  status: "complete",
  payment_status: "paid",
  client_reference_id: order.id,
  metadata: { owner_id: order.owner_id, wedding_id: order.wedding_id, offer: "wedding-edition" },
  currency: "usd",
  amount_subtotal: 3900,
  amount_total: 3900,
} as unknown as Stripe.Checkout.Session;
const line = {
  quantity: 1,
  amount_total: 3900,
  price: {
    type: "one_time",
    currency: "usd",
    unit_amount: 3900,
    product: { name: "Guestpaper Wedding Edition", metadata: { offer: "wedding-edition" } },
  },
};

function fulfillment(items = [line]) {
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const listLineItems = vi.fn().mockResolvedValue({ data: items, has_more: false });
  const db = { rpc } as unknown as Parameters<typeof fulfillCheckout>[0];
  const stripe = { checkout: { sessions: { listLineItems } } } as unknown as Stripe;
  return { run: (session: Stripe.Checkout.Session) => fulfillCheckout(db, stripe, order, session), rpc, listLineItems };
}

test("fulfillment grants access to exactly the order's wedding for the verified item", async () => {
  const { run, rpc, listLineItems } = fulfillment();
  expect(await run(paidSession)).toBe(true);
  expect(listLineItems).toHaveBeenCalledWith(order.session_id, { limit: 2, expand: ["data.price.product"] });
  expect(rpc).toHaveBeenCalledExactlyOnceWith("activate_wedding_edition", {
    p_wedding: order.wedding_id, p_owner: order.owner_id, p_reference: order.session_id,
  });
});

test("unpaid sessions and mismatched Stripe orders cannot grant access", async () => {
  const { run, rpc, listLineItems } = fulfillment();
  expect(await run({ ...paidSession, payment_status: "unpaid" })).toBe(false);
  expect(await run({ ...paidSession, status: "open" })).toBe(false);
  const mismatches = [
    { livemode: true },
    { id: "cs_test_other" },
    { client_reference_id: "other-order" },
    { amount_total: 3800 },
    { currency: "eur" },
    { metadata: { ...paidSession.metadata, owner_id: "other-owner" } },
    { metadata: { ...paidSession.metadata, wedding_id: "other-wedding" } },
  ];
  for (const mismatch of mismatches) {
    await expect(run({ ...paidSession, ...mismatch })).rejects.toThrow(/did not match/);
  }
  expect(listLineItems).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});

test("the paid line item needs the Wedding Edition product and one copy", async () => {
  const wrongProduct = { ...line, price: { ...line.price, product: { ...line.price.product, metadata: { offer: "other-product" } } } };
  for (const items of [[wrongProduct], [{ ...line, quantity: 2 }], [line, line]]) {
    const { run, rpc } = fulfillment(items);
    await expect(run(paidSession)).rejects.toThrow(/did not contain the Wedding Edition/);
    expect(rpc).not.toHaveBeenCalled();
  }
});

afterEach(() => vi.unstubAllEnvs());

test("the webhook checks signatures and only accepts the configured payment mode", async () => {
  vi.stubEnv("STRIPE_PAYMENT_MODE", "test");
  const secret = "whsec_guestpaper_test";
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_guestpaper");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
  vi.stubEnv("STRIPE_CHECKOUT_ORIGIN", order.return_origin);
  expect(stripeSettings()).toBeNull();
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_guestpaper");
  const stripe = new Stripe("sk_test_guestpaper");
  const payload = JSON.stringify({ type: "checkout.session.completed", livemode: true });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const request = (body: string) => new Request(order.return_origin + "/api/stripe/webhook", {
    method: "POST", body, headers: { "Stripe-Signature": signature },
  });
  expect((await webhook(request(payload + " "))).status).toBe(400);
  expect((await webhook(request(payload))).status).toBe(200);
});

test("live checkout requires opt-in and HTTPS, and verifies the paid live session", async () => {
  vi.stubEnv("STRIPE_PAYMENT_MODE", "live");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_guestpaper");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_live_guestpaper");
  vi.stubEnv("STRIPE_CHECKOUT_ORIGIN", order.return_origin);
  expect(stripeSettings()).toBeNull();
  vi.stubEnv("STRIPE_CHECKOUT_ORIGIN", "https://guestpaper.example");
  expect(stripeSettings()).toMatchObject({live:true});
  const session = { ...paidSession, livemode:true, id:"cs_live_guestpaper" };
  const liveOrder = { ...order, session_id:session.id };
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const db = {rpc} as unknown as Parameters<typeof fulfillCheckout>[0];
  const listLineItems = vi.fn().mockResolvedValue({data:[line],has_more:false});
  const stripe = {checkout:{sessions:{listLineItems}}} as unknown as Stripe;
  expect(await fulfillCheckout(db,stripe,liveOrder,session,true)).toBe(true);
  await expect(fulfillCheckout(db,stripe,liveOrder,{...session,livemode:false},true)).rejects.toThrow(/did not match/);
  expect(rpc).toHaveBeenCalledTimes(1);
});
