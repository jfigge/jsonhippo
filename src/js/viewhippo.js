/*
 * Copyright 2026 Jason Figge
 *
 * This file is part of JsonHippo.
 *
 * JsonHippo is free software: you can redistribute it and/or modify it under
 * the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option)
 * any later version.
 *
 * JsonHippo is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with JsonHippo. If not, see <https://www.gnu.org/licenses/>.
 */

/**
 * viewhippo.js — window.hippoViewer, the API ViewHippo drives JsonHippo through.
 *
 * ViewHippo is the herd's desktop app, built in the hippoherd repository (the
 * contract is its features/viewhippo-app-build-brief.md). It hosts this page
 * unchanged and calls these methods with executeJavaScript: there is no
 * Electron, IPC or Node here, and in a browser tab nothing calls them.
 *
 * The host's view of the document is the text, exactly as Save should write
 * it. load() takes the same path as the Text tab's file button (App.load),
 * not the paste path: a file is opened as it is, never unescaped.
 *
 * Every method returns plain data. Whatever the host gets back is cloned
 * across to it, so a parse result (the AST) must never leak out.
 */

import { parse } from "./parser/parser.js";
import { JsonHippoError } from "./parser/errors.js";

export const FORMATS = { reads: ["json"], writes: ["json"] };
export const FIND_COMMANDS = ["find", "next", "previous", "replace"];
export const THEMES = ["system", "light", "dark"];

/**
 * The API over an app with load(text, name) → Promise, a `text` getter and
 * setTheme(theme), showAbout(),
 * findCommand(name) and the changed-on-disk state, `disk`.
 */
export function createHippoViewer(app) {
  return {
    formats: { reads: [...FORMATS.reads], writes: [...FORMATS.writes] },

    /** Replace the document. Resolves once it is validated and shown. */
    async load(text, { name = null } = {}) {
      await app.load(String(text), name);
    },

    getText() {
      return app.text;
    },

    /**
     * JsonHippo writes JSON only, so this is the text as it stands, once it
     * is known to parse. Nothing is reformatted and nothing is lost.
     */
    exportAs(format) {
      if (!FORMATS.writes.includes(format)) {
        throw new Error(`Json Hippo can't export ${format}; it writes JSON only.`);
      }
      const text = app.text;
      try {
        parse(text);
      } catch (err) {
        if (!(err instanceof JsonHippoError)) throw err;
        throw new Error(err.toString(), { cause: err });
      }
      return { text, dropped: [] };
    },

    setTheme(mode) {
      if (!THEMES.includes(mode)) throw new Error(`Unknown theme "${mode}": use ${THEMES.join(", ")}.`);
      app.setTheme(mode);
    },

    /**
     * Open the About dialog. Its way in, the brand hippo, is hidden while
     * ViewHippo's tab strip shows; the app offers Help → About instead.
     */
    showAbout() {
      app.showAbout();
    },

    /** The host's Edit menu: "find", "next", "previous" or "replace" (find-bar.js). */
    find(command) {
      if (!FIND_COMMANDS.includes(command)) throw new Error(`Unknown find command "${command}": use ${FIND_COMMANDS.join(", ")}.`);
      app.findCommand(command);
    },

    /**
     * The open file changed on disk, or went, or is settled again: see
     * disk/disk-state.js. `message` is { rev, kind, base, text, … }.
     */
    diskChanged(message) {
      app.disk.diskChanged(message);
    },

    /** For the host's Save: would what changed on disk merge with the text as it is? */
    checkMerge(message) {
      return app.disk.checkMerge(message);
    },

    /** For the host's Save, once asked: merge it. */
    applyMerge(message) {
      return app.disk.applyMerge(message);
    },
  };
}

/**
 * What the changed-on-disk banner needs of ViewHippo's bridge: to say how a
 * change was settled, and to ask for another look (the Sync button). Without
 * the bridge nothing is ever found to have changed, and there is no Sync.
 */
export function diskHost(host = globalThis.viewHippoHost) {
  return {
    canCheck: typeof host?.checkDisk === "function",
    diskResolved: (rev, how) => host?.diskResolved?.(rev, how),
    checkDisk: () => host?.checkDisk?.(),
  };
}

/**
 * Tell ViewHippo the text may have changed: every edit, and every change made
 * from code. Its bridge (window.viewHippoHost, its host-preload.js) compares
 * the text with the saved text itself, for the tab's unsaved-changes dot. In a
 * browser tab, or a ViewHippo without the bridge, there is none: nothing.
 */
export function textChanged(host = globalThis.viewHippoHost) {
  if (typeof host?.changed === "function") host.changed();
}

/** Publish the API on `target` and tell the host it is ready. Call once the app has booted. */
export function installHippoViewer(app, target = window) {
  target.hippoViewer = createHippoViewer(app);
  target.dispatchEvent(new Event("hippoviewer-ready"));
}
