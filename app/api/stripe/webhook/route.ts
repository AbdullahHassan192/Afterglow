import type Stripe from "stripe";
import { fulfillStripeEvent, stripeClient, stripeSettings } from "../../../checkout/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const settings = stripeSettings();
  if (!settings) return new Response("Stripe checkout is unavailable.", { status: 503 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing Stripe signature.", { status: 400 });
  const stripe = stripeClient(settings.key);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, settings.secret);
  } catch {
    return new Response("Invalid Stripe signature.", { status: 400 });
  }

  if (event.livemode !== settings.live || (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded")) {
    return Response.json({ received: true });
  }

  try {
    await fulfillStripeEvent(stripe, event.data.object.id, settings.live);
    return Response.json({ received: true });
  } catch (error) {
    console.error("Guestpaper Stripe fulfillment failed.", event.id, error instanceof Error ? error.name : undefined);
    return new Response("Checkout fulfillment failed.", { status: 503 });
  }
}
