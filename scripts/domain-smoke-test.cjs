#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */

const { tests } = require("./domain-tests/harness.cjs");

require("./domain-tests/01-core-money-calendar.cjs");
require("./domain-tests/02-electric-excel.cjs");
require("./domain-tests/03-logout-monthly-login.cjs");
require("./domain-tests/04-origin-pullrefresh-bank.cjs");
require("./domain-tests/05-transaction-records.cjs");
require("./domain-tests/06-memo-rules-settings.cjs");
require("./domain-tests/07-screens-electric-analytics.cjs");
require("./domain-tests/08-lookup-hooks-memo.cjs");
require("./domain-tests/09-design-tokens-shared-controls.cjs");
require("./domain-tests/10-bottom-sheet-form-consistency.cjs");
require("./domain-tests/11-nonblocking-feedback-confirm-dialogs.cjs");


(async () => {
  for (const { name, run } of tests) {
    await run();
    console.log(`ok - ${name}`);
  }

  console.log(`domain smoke tests passed: ${tests.length}`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
