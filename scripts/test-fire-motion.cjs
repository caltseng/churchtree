'use strict';
require('./test-fire-browser.cjs')
  .motion()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
