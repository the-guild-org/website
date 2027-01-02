import { createMimeMessage } from 'mimetext';
import { CrispClient } from './crisp-client';
import { sendEmail } from './email';
import { jsonResponse } from './http';
import { verifyTurnstileToken } from './turnstile';

export async function handleContactUs(options: {
  email: SendEmail;
  request: Request;
  body: unknown;
  crisp: CrispClient;
  turnstileSecret: string;
  reportError: (error: unknown) => void;
}) {
  const body = options.body as {
    email?: unknown;
    name?: unknown;
    notes?: unknown;
    heardFrom?: unknown;
    turnstileToken?: unknown;
  } | null;

  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const notes = typeof body?.notes === 'string' ? body.notes : '';
  // Optional free text. Kept to one short line, because it becomes a line of
  // the email and a value in Crisp.
  const heardFrom =
    typeof body?.heardFrom === 'string'
      ? truncate(body.heardFrom.replace(/\s+/g, ' ').trim(), 200)
      : '';
  const turnstileToken = typeof body?.turnstileToken === 'string' ? body.turnstileToken : '';

  if (!email || !name) {
    return jsonResponse({ error: 'Name and email are required' }, 400, options.request.headers);
  }

  // A missing secret throws (and reaches Sentry) rather than silently letting
  // every submission through.
  if (!options.turnstileSecret) {
    throw new Error('TURNSTILE_SECRET_KEY is not configured');
  }

  const human =
    !!turnstileToken &&
    (await verifyTurnstileToken({
      secret: options.turnstileSecret,
      token: turnstileToken,
      remoteIp: options.request.headers.get('CF-Connecting-IP'),
    }));

  if (!human) {
    return jsonResponse({ error: 'Captcha verification failed' }, 403, options.request.headers);
  }

  await sendEmail(
    options.email,
    'contact@the-guild.dev',
    'contact@the-guild.dev',
    `Contact Us Form Submission - The Guild (${email})`,
    [
      `Name: ${name}`,
      `Email: ${email}`,
      ...(heardFrom ? [`Heard about us from: ${heardFrom}`] : []),
      `Notes: ${notes}`,
    ].join('\n'),
    createMimeMessage().setSender(email),
  );

  // The email is out, so the message has arrived. A Crisp failure is reported, but must not
  // reach the visitor as an error: they would send the same message again.
  try {
    await addContactToCrisp(options.crisp, { email, name, heardFrom });
  } catch (error) {
    options.reportError(error);
  }

  return jsonResponse({ success: true }, 200, options.request.headers);
}

async function addContactToCrisp(
  crisp: CrispClient,
  contact: { email: string; name: string; heardFrom: string },
) {
  let crispUser = await crisp.getCrispUser(contact.email);

  if (!crispUser) {
    crispUser = await crisp.addNewCrispUser({
      email: contact.email,
      person: {
        nickname: contact.name,
      },
    });
  }

  await crisp.addCrispUserEvent(crispUser.people_id, {
    text: 'contact:website',
    data: {
      Details: `Contacted us through our website`,
      // Crisp allows only letters, digits, "_" and "-" in a key, and 120 characters in a value.
      // The email has the whole answer.
      ...(contact.heardFrom && { heard_about_us_from: truncate(contact.heardFrom, 120) }),
    },
    color: 'grey',
  });
}

/** Cuts the text to `length` characters. Drops half an emoji at the cut, which is not valid text. */
function truncate(text: string, length: number) {
  return text.slice(0, length).replace(/[\uD800-\uDBFF]$/, '');
}
