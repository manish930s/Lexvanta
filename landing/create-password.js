(function () {
  const emailSlot = document.getElementById("accountEmail");
  const form = document.querySelector(".auth-form");
  const passwordInput = document.getElementById("password");
  const confirmInput = document.getElementById("confirmPassword");
  const submitButton = document.getElementById("createPasswordSubmit");
  const statusNode = document.getElementById("createPasswordStatus");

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

  let signupEmail = "";
  try {
    signupEmail = (sessionStorage.getItem("lexvanta.signupEmail") || "").trim();
  } catch (error) {
    signupEmail = "";
  }

  if (emailSlot && signupEmail) {
    emailSlot.textContent = signupEmail;
  }

  if (!signupEmail) {
    setStatus("Email is missing. Go back and enter your email again.", "error");
  }

  const validatePasswords = () => {
    if (!passwordInput || !confirmInput) {
      return false;
    }

    if (passwordInput.value && passwordInput.value.length < 8) {
      passwordInput.setCustomValidity("Password must be at least 8 characters.");
    } else {
      passwordInput.setCustomValidity("");
    }

    if (confirmInput.value && confirmInput.value !== passwordInput.value) {
      confirmInput.setCustomValidity("Passwords do not match.");
    } else {
      confirmInput.setCustomValidity("");
    }

    return passwordInput.checkValidity() && confirmInput.checkValidity();
  };

  if (passwordInput && confirmInput) {
    passwordInput.addEventListener("input", validatePasswords);
    confirmInput.addEventListener("input", validatePasswords);
  }

  if (form && passwordInput && confirmInput && submitButton) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!validatePasswords() || !form.checkValidity()) {
        form.reportValidity();
        return;
      }

      if (!signupEmail) {
        setStatus("Email is missing. Go back and enter your email again.", "error");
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
      setStatus("Creating your account...", "info");

      try {
        const { data, error } = await auth.client.auth.signUp({
          email: signupEmail,
          password: passwordInput.value,
        });

        if (error) {
          setStatus("Could not create account right now. Please try again.", "error");
          return;
        }

        try {
          sessionStorage.removeItem("lexvanta.signupEmail");
          sessionStorage.setItem("lexvanta.authNotice", "Account created. Please verify your email, then sign in.");
        } catch (storageError) {
          // Ignore storage failures so account flow can continue.
        }

        if (data && data.session) {
          setStatus("Account created. Redirecting...", "success");
          const productUrl = window.lexvantaAuth && typeof window.lexvantaAuth.getProductUrl === "function"
            ? window.lexvantaAuth.getProductUrl()
            : "index.html";
          window.location.href = productUrl;
          return;
        }

        setStatus("Account created. Verify your email, then sign in.", "success");
        window.location.href = "signin.html";
      } finally {
        submitButton.disabled = false;
      }
    });
  }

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
})();
