(function () {
  const form = document.querySelector(".auth-form");
  const emailInput = document.getElementById("signupEmail");
  if (!form || !emailInput) {
    return;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    if (!email) {
      return;
    }

    try {
      sessionStorage.setItem("lexvanta.signupEmail", email);
    } catch (error) {
      // Ignore storage failures.
    }

    window.location.href = "create-password.html";
  });
})();
