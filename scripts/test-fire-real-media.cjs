'use strict';
require('./test-fire-browser.cjs')
  .realMedia()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
