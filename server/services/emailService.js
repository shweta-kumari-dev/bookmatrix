import nodemailer from "nodemailer";

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatEmailDate = (dateValue) => {
  if (!dateValue) return "—";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const createTransporter = () => {
  const requiredConfig = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASSWORD",
  ];

  const missingConfig = requiredConfig.filter(
    (key) => !process.env[key]
  );

  if (missingConfig.length > 0) {
    throw new Error(
      `SMTP configuration is missing: ${missingConfig.join(", ")}`
    );
  }

  const port = Number(process.env.SMTP_PORT);

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error("SMTP_PORT must be a valid port number");
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
};

export const verifySmtpConnection = async () => {
  const transporter = createTransporter();
  await transporter.verify();
  return true;
};

export const sendPasswordResetEmail = async ({
  email,
  name,
  resetUrl,
}) => {
  const transporter = createTransporter();

  await transporter.sendMail({
    from: `"Libryo" <${process.env.SMTP_USER}>`,
    to: email,
    subject: "Reset your Libryo password",

    text: `Hello ${name},

We received a request to reset your Libryo account password.

Use the following link to create a new password:

${resetUrl}

This link will expire in 15 minutes.

If you did not request a password reset, you can safely ignore this email.

Regards,
Libryo Library Management System`,

    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
        <h2>Reset your Libryo password</h2>

        <p>Hello ${escapeHtml(name)},</p>

        <p>
          We received a request to reset your Libryo account password.
        </p>

        <p>
          Click the button below to create a new password:
        </p>

        <p>
          <a
            href="${escapeHtml(resetUrl)}"
            style="
              display: inline-block;
              padding: 12px 20px;
              background: #0f766e;
              color: #ffffff;
              text-decoration: none;
              border-radius: 6px;
            "
          >
            Reset Password
          </a>
        </p>

        <p>
          This link will expire in <strong>15 minutes</strong>.
        </p>

        <p>
          If you did not request a password reset, you can safely ignore
          this email.
        </p>

        <p>
          Regards,<br />
          <strong>Libryo Library Management System</strong>
        </p>
      </div>
    `,
  });
};

export const sendBookIssueRequestEmailToAdmins = async ({
  adminEmails,
  studentName,
  studentEmail,
  bookTitle,
  dueDate,
}) => {
  const recipients = [
    ...new Set(
      (adminEmails || [])
        .map((item) => String(item || "").trim())
        .filter(Boolean)
    ),
  ];

  if (recipients.length === 0) {
    return;
  }

  const transporter = createTransporter();
  const formattedDue = formatEmailDate(dueDate);
  const manageUrl = `${process.env.CLIENT_URL || "http://localhost:5173"}/admin/borrows`;

  await transporter.sendMail({
    from: `"Libryo" <${process.env.SMTP_USER}>`,
    to: recipients.join(", "),
    subject: `New Book Issue Request: "${bookTitle}"`,

    text: `Hello Admin,

${studentName} (${studentEmail}) has requested to borrow "${bookTitle}".

Requested Due Date: ${formattedDue}

Review and approve or reject this request in Borrow Management:
${manageUrl}

Regards,
Libryo Library Management System`,

    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px;">
        <h2 style="color: #102022; margin-bottom: 12px;">New Book Issue Request</h2>

        <p>Hello Admin,</p>

        <p>
          A student has requested to borrow a book and is awaiting your confirmation:
        </p>

        <div style="background: #f8f7f4; border: 1px solid #e2e8f0; padding: 14px 16px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Book:</strong> ${escapeHtml(bookTitle)}</p>
          <p style="margin: 4px 0;"><strong>Student:</strong> ${escapeHtml(studentName)} (${escapeHtml(studentEmail)})</p>
          <p style="margin: 4px 0;"><strong>Requested Due Date:</strong> ${escapeHtml(formattedDue)}</p>
        </div>

        <p>
          <a
            href="${escapeHtml(manageUrl)}"
            style="
              display: inline-block;
              padding: 11px 20px;
              background: #102022;
              color: #ffffff;
              text-decoration: none;
              font-weight: bold;
            "
          >
            Review Issue Request
          </a>
        </p>

        <p style="margin-top: 20px;">
          Regards,<br />
          <strong>Libryo Library Management System</strong>
        </p>
      </div>
    `,
  });
};

export const sendBookIssueDecisionEmailToStudent = async ({
  email,
  name,
  bookTitle,
  approved,
  dueDate,
  reason = "",
}) => {
  if (!email) {
    return;
  }

  const transporter = createTransporter();
  const formattedDue = formatEmailDate(dueDate);
  const clientBase = process.env.CLIENT_URL || "http://localhost:5173";
  const targetUrl = approved
    ? `${clientBase}/student/my-books`
    : `${clientBase}/student/books`;

  if (approved) {
    await transporter.sendMail({
      from: `"Libryo" <${process.env.SMTP_USER}>`,
      to: email,
      subject: `Book Issue Approved: "${bookTitle}"`,

      text: `Hello ${name},

Your request to borrow "${bookTitle}" has been approved by the library administrator.

Due Date: ${formattedDue}

Please return the book on or before the due date to avoid daily overdue fines.
View your borrowed books: ${targetUrl}

Regards,
Libryo Library Management System`,

      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px;">
          <h2 style="color: #0f766e; margin-bottom: 12px;">Book Issue Approved</h2>

          <p>Hello ${escapeHtml(name)},</p>

          <p>
            Good news! Your request to borrow <strong>${escapeHtml(bookTitle)}</strong> has been approved and the book is now issued to your account.
          </p>

          <div style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 14px 16px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Book:</strong> ${escapeHtml(bookTitle)}</p>
            <p style="margin: 4px 0;"><strong>Due Date:</strong> ${escapeHtml(formattedDue)}</p>
          </div>

          <p>
            Please return the book on or before the due date to avoid daily overdue fines.
          </p>

          <p>
            <a
              href="${escapeHtml(targetUrl)}"
              style="
                display: inline-block;
                padding: 11px 20px;
                background: #102022;
                color: #ffffff;
                text-decoration: none;
                font-weight: bold;
              "
            >
              View My Books
            </a>
          </p>

          <p style="margin-top: 20px;">
            Regards,<br />
            <strong>Libryo Library Management System</strong>
          </p>
        </div>
      `,
    });

    return;
  }

  await transporter.sendMail({
    from: `"Libryo" <${process.env.SMTP_USER}>`,
    to: email,
    subject: `Book Issue Request Rejected: "${bookTitle}"`,

    text: `Hello ${name},

Your request to borrow "${bookTitle}" was rejected by the library administrator.${
      reason ? `\n\nReason: ${reason}` : ""
    }

You can browse other available books here: ${targetUrl}

Regards,
Libryo Library Management System`,

    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px;">
        <h2 style="color: #b91c1c; margin-bottom: 12px;">Book Issue Request Rejected</h2>

        <p>Hello ${escapeHtml(name)},</p>

        <p>
          Your request to borrow <strong>${escapeHtml(bookTitle)}</strong> was not approved by the library administrator.
        </p>

        ${
          reason
            ? `<div style="background: #fef2f2; border: 1px solid #fecaca; padding: 14px 16px; margin: 16px 0;">
                <p style="margin: 0;"><strong>Reason:</strong> ${escapeHtml(reason)}</p>
              </div>`
            : ""
        }

        <p>
          <a
            href="${escapeHtml(targetUrl)}"
            style="
              display: inline-block;
              padding: 11px 20px;
              background: #102022;
              color: #ffffff;
              text-decoration: none;
              font-weight: bold;
            "
          >
            Browse Library
          </a>
        </p>

        <p style="margin-top: 20px;">
          Regards,<br />
          <strong>Libryo Library Management System</strong>
        </p>
      </div>
    `,
  });
};