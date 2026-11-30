async function frame(page) {
    await page.evaluate(() => new Promise(requestAnimationFrame));
}

async function timelineIdle(page) {
    await page.waitForFunction(() => document.querySelector('#graph svg') &&
        ![...document.querySelectorAll('#graph svg, #graph svg *')].some(element => element.__transition));
}

async function resizeGraph(page, viewport) {
    const previous = await page.locator('#graph svg').elementHandle();
    try {
        await page.setViewportSize(viewport);
        await page.waitForFunction(svg => document.querySelector('#graph svg') !== svg, previous);
        await timelineIdle(page);
    } finally {
        await previous.dispose();
    }
}

module.exports = {frame, timelineIdle, resizeGraph};
