(function () {
  const toggles = document.querySelectorAll("[data-toggle]");
  toggles.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-toggle");
      const input = document.getElementById(targetId);
      if (!input) {
        return;
      }

      input.type = input.type === "password" ? "text" : "password";
    });
  });

  const form = document.querySelector(".auth-form");
  const emailInput = document.getElementById("signinEmail");
  const passwordInput = document.getElementById("signinPassword");
  const submitButton = document.getElementById("signinSubmit");
  const statusNode = document.getElementById("signinStatus");

  const setStatus = (message, type) => {
    if (!statusNode) {
      return;
    }

    statusNode.textContent = message || "";
    statusNode.classList.remove("is-error", "is-success", "is-info");
    if (type) {
      statusNode.classList.add(type === "error" ? "is-error" : type === "success" ? "is-success" : "is-info");
    }
  };

  try {
    const notice = sessionStorage.getItem("lexvanta.authNotice") || "";
    if (notice) {
      setStatus(notice, "success");
      sessionStorage.removeItem("lexvanta.authNotice");
    }
  } catch (error) {
    // Ignore storage failures so sign-in can continue.
  }

  if (!form || !emailInput || !passwordInput || !submitButton) {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const auth = window.lexvantaAuth && typeof window.lexvantaAuth.createClient === "function"
      ? window.lexvantaAuth.createClient()
      : { client: null, error: "Auth client helper is unavailable." };

    if (!auth.client) {
      setStatus(auth.error || "Supabase is not configured.", "error");
      return;
    }

    submitButton.disabled = true;
    setStatus("Signing you in...", "info");

    try {
      const { error } = await auth.client.auth.signInWithPassword({
        email: emailInput.value.trim(),
        password: passwordInput.value,
      });

      if (error) {
        setStatus("Sign in failed. Check credentials and verify your email.", "error");
        return;
      }

      try {
        sessionStorage.removeItem("lexvanta.signupEmail");
      } catch (storageError) {
        // Ignore storage failures so sign-in can continue.
      }

      setStatus("Signed in. Redirecting...", "success");
      const productUrl = window.lexvantaAuth && typeof window.lexvantaAuth.getProductUrl === "function"
        ? window.lexvantaAuth.getProductUrl()
        : "index.html";
      window.location.href = productUrl;
    } finally {
      submitButton.disabled = false;
    }
  });
})();
