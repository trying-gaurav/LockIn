import {
  EdgeContext,
  jsonResponse,
  signSessionTokenEdge,
} from "../../../shared/razorpayEdge";

export async function onRequestPost(context: EdgeContext): Promise<Response> {
  try {
    const body = (await context.request.json().catch(() => ({}))) as {
      uid?: string;
      email?: string;
      name?: string;
    };

    const { uid, email, name } = body;
    if (
      typeof uid !== "string" ||
      !uid.trim() ||
      typeof email !== "string" ||
      !email.includes("@")
    ) {
      return jsonResponse({ error: "Valid uid and email are required." }, 400);
    }

    const token = await signSessionTokenEdge(
      {
        uid: uid.trim(),
        email: email.trim().toLowerCase(),
        name: typeof name === "string" && name.trim() ? name.trim() : "Aspirant",
      },
      context.env
    );

    return jsonResponse({ token });
  } catch {
    return jsonResponse({ error: "Unable to issue session token." }, 500);
  }
}
