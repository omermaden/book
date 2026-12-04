# Security and privacy

This MVP has no backend, authentication, cloud storage, AI requests, analytics, or server-side credentials. Manuscripts and exports remain in the browser. Local storage and downloaded backups are unencrypted.

Import validation enforces schema, size, identifier, date, and string bounds. User text is escaped in XML and rendered as text in React. No imported HTML is executed. These measures are not a substitute for a full security review.

Do not put secrets in frontend code or in `VITE_*` environment variables. If AI is added later, use a separate server that holds credentials, restricts requests, and obtains informed consent before transmitting manuscript text.

For a vulnerability, use this repository's private GitHub security reporting if enabled. If it is unavailable, open an issue requesting a private contact channel without exploit details, credentials, or private manuscripts. No monitored security email or response-time guarantee is currently offered.
