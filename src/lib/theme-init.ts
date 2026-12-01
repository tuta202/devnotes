/** Server-safe part of the theme code (the root layout imports this one; the hook lives in theme.ts, client only). */
export const THEME_KEY = "theme";

/** Runs in <head> before the first paint so a chosen theme never flashes the other one. */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})();`;
