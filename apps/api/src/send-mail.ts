interface Email {
  to: string;
  subject: string;
  text: string;
}

export async function sendMail(config: { apiKey: string; from: string }, email: Email) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      'content-type': 'application/json',
      'user-agent': 'Duagop/1.0',
    },
    body: JSON.stringify({ ...email, from: config.from, to: [email.to] }),
  });
  if (!response.ok) throw new Error('Email delivery failed');
}
