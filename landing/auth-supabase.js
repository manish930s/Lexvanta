(function (window) {
  "use strict";

  function readMeta(name) {
    var node = document.querySelector('meta[name="' + name + '"]');
    if (!node) {
      return "";
    }

    return (node.getAttribute("content") || "").trim();
  }

  function getConfig() {
    var url = readMeta("lexvanta-supabase-url") || (window.LEXVANTA_SUPABASE_URL || "").trim();
    var anonKey = readMeta("lexvanta-supabase-anon-key") || (window.LEXVANTA_SUPABASE_ANON_KEY || "").trim();

    return {
      url: url,
      anonKey: anonKey,
    };
  }

  function getBaseUrl() {
    return (window.LEXVANTA_APP_BASE_URL || "").trim();
  }

  function resolveUrl(target, fallbackPath) {
    var value = (target || "").trim() || fallbackPath;
    if (!value) {
      return "";
    }

    var base = getBaseUrl() || window.location.origin;

    try {
      return new URL(value, base).href;
    } catch (error) {
      return value;
    }
  }

  function getProductUrl() {
    return resolveUrl(window.LEXVANTA_PRODUCT_URL, "/dashboard");
  }

  function getSignInUrl() {
    return resolveUrl(window.LEXVANTA_SIGNIN_URL, "/signin");
  }

  function getSignUpUrl() {
    return resolveUrl(window.LEXVANTA_SIGNUP_URL, "/signup");
  }

  function createClient() {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      return {
        client: null,
        error: "Supabase SDK failed to load. Check network access and CSP settings.",
      };
    }

    var config = getConfig();
    if (!config.url || !config.anonKey) {
      return {
        client: null,
        error: "Supabase is not configured. Add URL and anon key in auth-config.js.",
      };
    }

    try {
      var client = window.supabase.createClient(config.url, config.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });

      return {
        client: client,
        error: "",
      };
    } catch (error) {
      return {
        client: null,
        error: "Unable to initialize Supabase client.",
      };
    }
  }

  window.lexvantaAuth = {
    getConfig: getConfig,
    getProductUrl: getProductUrl,
    getSignInUrl: getSignInUrl,
    getSignUpUrl: getSignUpUrl,
    createClient: createClient,
  };
})(window);
