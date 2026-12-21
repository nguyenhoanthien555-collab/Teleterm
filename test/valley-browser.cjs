'use strict';
const puppeteer = require('puppeteer-core');

module.exports = function launchValleyBrowser() {
    const executablePath = process.env.TELETERM_QA_BROWSER;
    if (executablePath && /(?:^|[\\/])firefox(?:\.exe)?$/i.test(executablePath)) {
        return puppeteer.launch({ browser:'firefox', executablePath, headless:true,
            extraPrefsFirefox:{ 'webgl.force-enabled':true } });
    }
    return puppeteer.launch({
        ...(executablePath ? {executablePath} : {channel:'chrome'}),
        // Edge can start without a default tab. Every fixture opens its own page.
        waitForInitialPage: !/[\\/]msedge\.exe$/i.test(executablePath || ''),
        headless:true,
        args:['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=default']
    });
};
