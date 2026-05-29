(function () {
  const statusNode = document.getElementById("sessionStatus");
  const emailNode = document.getElementById("userEmail");
  const idNode = document.getElementById("userId");
  const signoutButton = document.getElementById("signoutButton");

  const setStatus = (message, tone) => {
    if (!statusNode) {
      return;
    }

    statusNode.textContent = message;
    statusNode.classList.remove("error", "success");
    if (tone) {
      statusNode.classList.add(tone);
    }
  };

  const redirectToSignin = () => {
    window.location.href = "signin.html";
  };

  const auth = window.lexvantaAuth && typeof window.lexvantaAuth.createClient === "function"
    ? window.lexvantaAuth.createClient()
    : { client: null, error: "Auth client helper is unavailable." };

  if (!auth.client) {
    setStatus(auth.error || "Supabase auth is not configured.", "error");
    return;
  }

  const applySession = (session) => {
    if (!session || !session.user) {
      redirectToSignin();
      return;
    }

    const user = session.user;
    if (emailNode) {
      emailNode.textContent = user.email || "-";
    }

    if (idNode) {
      idNode.textContent = user.id || "-";
    }

    setStatus("You are signed in.", "success");
  };

  auth.client.auth.getSession()
    .then(({ data, error }) => {
      if (error || !data || !data.session) {
        redirectToSignin();
        return;
      }

      applySession(data.session);
    })
    .catch(() => {
      redirectToSignin();
    });

  auth.client.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      redirectToSignin();
      return;
    }

    applySession(session);
  });

  if (!signoutButton) {
    return;
  }

  signoutButton.addEventListener("click", async () => {
    signoutButton.disabled = true;
    setStatus("Signing you out...", "");

    try {
      await auth.client.auth.signOut();
    } finally {
      redirectToSignin();
    }
  });
})();
