import { beforeEach } from 'vitest';
import { commands } from 'vitest/browser';
import './commands';

/**
 * Parks the real pointer off the page before every browser test.
 *
 * Vitest runs the files of one browser in a few long lived pages, one file
 * after another, and Playwright's pointer stays where the last real mouse
 * move or userEvent click left it. A later file that renders a control under
 * that point finds it in :hover, and its hover fill, so its painted colours
 * depend on which file ran before it in that page. A point just outside the
 * frame hovers nothing in Chromium, Firefox or WebKit.
 *
 * The release after the move frees a button a failed test left held between
 * its own down and up, so this test does not start in the middle of a drag.
 * It lands outside the frame, so it clicks nothing in the test page.
 */
beforeEach(async () => {
	await commands.mouse([['move', -1, -1], ['up']]);
});
