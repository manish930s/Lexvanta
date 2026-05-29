(function () {
  const signinLink = document.getElementById("headerSignin");
  const signupLink = document.getElementById("headerSignup");
  const signoutButton = document.getElementById("headerSignout");

  if (!signinLink || !signupLink || !signoutButton) {
    return;
  }

  const shouldRedirectToProduct = document.body.getAttribute("data-auth-redirect") === "product";

  const getSignInUrl = () => {
    if (!window.lexvantaAuth || typeof window.lexvantaAuth.getSignInUrl !== "function") {
      return "/signin";
    }

    return window.lexvantaAuth.getSignInUrl();
  };

  const getSignUpUrl = () => {
    if (!window.lexvantaAuth || typeof window.lexvantaAuth.getSignUpUrl !== "function") {
      return "/signup";
    }

    return window.lexvantaAuth.getSignUpUrl();
  };

  const applyAuthLinks = () => {
    const signinUrl = getSignInUrl();
    const signupUrl = getSignUpUrl();

    signinLink.setAttribute("href", signinUrl);
    signupLink.setAttribute("href", signupUrl);

    const signinTargets = document.querySelectorAll("a[data-auth-link='signin']");
    const signupTargets = document.querySelectorAll("a[data-auth-link='signup']");

    signinTargets.forEach((node) => {
      node.setAttribute("href", signinUrl);
    });

    signupTargets.forEach((node) => {
      node.setAttribute("href", signupUrl);
    });
  };

  applyAuthLinks();

  const setLoggedOut = () => {
    signinLink.classList.remove("hidden");
    signupLink.classList.remove("hidden");
    signoutButton.classList.add("hidden");
  };

  const setLoggedIn = () => {
    signinLink.classList.add("hidden");
    signupLink.classList.add("hidden");
    signoutButton.classList.remove("hidden");
  };

  const getProductUrl = () => {
    if (!window.lexvantaAuth || typeof window.lexvantaAuth.getProductUrl !== "function") {
      return "index.html";
    }

    return window.lexvantaAuth.getProductUrl();
  };

  const maybeRedirectToProduct = () => {
    if (!shouldRedirectToProduct) {
      return;
    }

    const productUrl = getProductUrl();
    if (!productUrl) {
      return;
    }

    let resolvedTarget = "";
    try {
      resolvedTarget = new URL(productUrl, window.location.href).href;
    } catch (error) {
      return;
    }

    const current = window.location.href;
    if (resolvedTarget === current) {
      return;
    }

    window.location.href = resolvedTarget;
  };

  const auth = window.lexvantaAuth && typeof window.lexvantaAuth.createClient === "function"
    ? window.lexvantaAuth.createClient()
    : { client: null };

  if (!auth.client) {
    setLoggedOut();
    return;
  }

  auth.client.auth.getSession()
    .then(({ data, error }) => {
      if (error || !data || !data.session) {
        setLoggedOut();
        return;
      }

      setLoggedIn();
      maybeRedirectToProduct();
    })
    .catch(() => {
      setLoggedOut();
    });

  auth.client.auth.onAuthStateChange((_event, session) => {
    if (session) {
      setLoggedIn();
      maybeRedirectToProduct();
      return;
    }

    setLoggedOut();
  });

  signoutButton.addEventListener("click", async () => {
    signoutButton.disabled = true;

    try {
      await auth.client.auth.signOut();
    } finally {
      signoutButton.disabled = false;
      setLoggedOut();
    }
  });
})();
