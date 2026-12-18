# Security policy

## Secret handling

Never commit Telegram bot tokens, chat IDs intended to be private, passwords, OTPs, recovery codes, or provider credentials. Configure secrets in Render Environment Variables or an untracked local `.env` file.

## Data handling

The application forwards only the fields submitted by the visitor, page by page, to the configured Telegram destination. Do not enter sensitive personal data. The API does not persist form content in a database.

## Reporting

If you find a security issue, do not publish credentials or exploit details in an issue. Contact the repository owner privately through GitHub.
