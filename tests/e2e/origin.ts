// One place for the e2e server's address. Set SAFF_E2E_PORT to run several suites side by side.
export const E2E_PORT = Number(process.env.SAFF_E2E_PORT || 3100);
export const E2E_ORIGIN = `http://127.0.0.1:${E2E_PORT}`;
