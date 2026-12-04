# Contributing

Use Node.js 24 LTS and install with `npm ci`. Keep changes focused and describe the user-visible behavior in a pull request.

Before submitting:

```sh
npx playwright install chromium
npm run check
```

Add meaningful tests for changes to manuscript persistence, backup validation, publishing, and data-loss prevention. Test a real PDF and EPUB when modifying exports. Do not claim reader compatibility without testing it.

Keep manuscript processing local by default. Do not add analytics, network manuscript uploads, provider credentials, or a generation button that does not perform a real operation. Treat imported manuscript text as untrusted data and escape it at the output boundary.

The backup schema is versioned. A breaking change needs explicit migration and recovery handling. Preserve the original data when migration or parsing fails. Keep English and Turkish labels aligned and controls keyboard-accessible.

Never commit `.env` files, API keys, personal writing, local browser profiles, or test artifacts. Contributions are made under the repository's MIT license; third-party assets must have a compatible documented license.
