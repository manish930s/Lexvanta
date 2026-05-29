(function () {
  const playVideoSafely = (video) => {
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch((error) => {
        if (error && error.name === "AbortError") {
          return;
        }
      });
    }
  };

  const wireVideoToggle = (videoId, toggleId, iconId, label) => {
    const video = document.getElementById(videoId);
    const toggle = document.getElementById(toggleId);
    const icon = document.getElementById(iconId);

    if (!video || !toggle || !icon) {
      return;
    }

    const syncState = () => {
      if (video.paused) {
        icon.textContent = "play_arrow";
        toggle.setAttribute("aria-label", `Play ${label} video`);
      } else {
        icon.textContent = "pause";
        toggle.setAttribute("aria-label", `Pause ${label} video`);
      }
    };

    toggle.addEventListener("click", () => {
      if (video.paused) {
        playVideoSafely(video);
      } else {
        video.pause();
      }
    });

    video.addEventListener("play", syncState);
    video.addEventListener("pause", syncState);
    syncState();
  };

  const wireHowItWorksSteps = () => {
    const video = document.getElementById("howItWorksVideo");
    const source = video ? video.querySelector("source") : null;
    const steps = Array.from(document.querySelectorAll("#howItWorksSteps .how-step"));

    if (!video || !source || !steps.length) {
      return;
    }

    const setActiveStep = (step) => {
      steps.forEach((item) => item.classList.remove("is-active"));
      step.classList.add("is-active");

      const nextVideo = step.getAttribute("data-how-video");
      const nextType = step.getAttribute("data-how-type") || "video/mp4";
      const nextPoster = step.getAttribute("data-how-poster");

      if (nextPoster) {
        video.setAttribute("poster", nextPoster);
      }

      if (nextVideo && source.getAttribute("src") !== nextVideo) {
        source.setAttribute("src", nextVideo);
        source.setAttribute("type", nextType);
        video.load();
      }

      playVideoSafely(video);
    };

    steps.forEach((step) => {
      step.addEventListener("click", () => setActiveStep(step));
    });

    const initial = steps.find((step) => step.classList.contains("is-active")) || steps[0];
    if (initial) {
      setActiveStep(initial);
    }
  };

  const wireBenefitsSteps = () => {
    const video = document.getElementById("benefitsVideo");
    const source = video ? video.querySelector("source") : null;
    const steps = Array.from(document.querySelectorAll("#benefitsSteps .benefit-step"));

    if (!video || !source || !steps.length) {
      return;
    }

    const setActiveStep = (step) => {
      steps.forEach((item) => item.classList.remove("is-active"));
      step.classList.add("is-active");

      const nextVideo = step.getAttribute("data-benefit-video");
      const nextType = step.getAttribute("data-benefit-type") || "video/mp4";
      const nextPoster = step.getAttribute("data-benefit-poster");

      if (nextPoster) {
        video.setAttribute("poster", nextPoster);
      }

      if (nextVideo && source.getAttribute("src") !== nextVideo) {
        source.setAttribute("src", nextVideo);
        source.setAttribute("type", nextType);
        video.load();
      }

      playVideoSafely(video);
    };

    steps.forEach((step) => {
      step.addEventListener("click", () => setActiveStep(step));
    });

    const initial = steps.find((step) => step.classList.contains("is-active")) || steps[0];
    if (initial) {
      setActiveStep(initial);
    }
  };

  const wireExploreTabs = () => {
    const tabs = Array.from(document.querySelectorAll("#exploreTabs .explore-tab"));
    const previewImage = document.getElementById("explorePreviewImage");

    if (!tabs.length || !previewImage) {
      return;
    }

    let pendingSrc = null;
    let revealTimer = null;
    let switchStartedAt = 0;
    let autoSwitchTimer = null;

    const restartAutoSwitch = () => {
      window.clearInterval(autoSwitchTimer);
      autoSwitchTimer = window.setInterval(() => {
        const activeIndex = tabs.findIndex((item) => item.classList.contains("is-active"));
        const nextIndex = activeIndex >= 0 ? (activeIndex + 1) % tabs.length : 0;
        setActiveTab(tabs[nextIndex], false);
      }, 3000);
    };

    const setActiveTab = (tab, shouldRestartAuto = true) => {
      tabs.forEach((item) => item.classList.remove("is-active"));
      tab.classList.add("is-active");

      const nextImage = tab.getAttribute("data-explore-image");
      const nextAlt = tab.getAttribute("data-explore-alt") || "Lexvanta workflow preview";

      previewImage.setAttribute("alt", nextAlt);

      if (!nextImage || previewImage.getAttribute("src") === nextImage) {
        if (shouldRestartAuto) {
          restartAutoSwitch();
        }
        return;
      }

      pendingSrc = nextImage;
      switchStartedAt = performance.now();
      window.clearTimeout(revealTimer);
      previewImage.classList.add("is-switching");

      const preloaded = new Image();
      preloaded.decoding = "async";
      preloaded.src = nextImage;

      const commitImage = () => {
        if (pendingSrc !== nextImage) {
          return;
        }

        previewImage.setAttribute("src", nextImage);
      };

      preloaded.onload = commitImage;
      preloaded.onerror = commitImage;

      if (shouldRestartAuto) {
        restartAutoSwitch();
      }
    };

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => setActiveTab(tab));
    });

    previewImage.addEventListener("load", () => {
      if (!pendingSrc || previewImage.getAttribute("src") !== pendingSrc) {
        return;
      }

      const elapsed = performance.now() - switchStartedAt;
      const revealDelay = Math.max(90, 240 - elapsed);

      window.clearTimeout(revealTimer);
      revealTimer = window.setTimeout(() => {
        previewImage.classList.remove("is-switching");
        pendingSrc = null;
      }, revealDelay);
    });

    previewImage.addEventListener("error", () => {
      previewImage.classList.remove("is-switching");
      pendingSrc = null;
    });

    const initial = tabs.find((tab) => tab.classList.contains("is-active")) || tabs[0];
    if (initial) {
      setActiveTab(initial, false);
    }

    restartAutoSwitch();
  };

  wireVideoToggle("heroVideo", "heroVideoToggle", "heroVideoIcon", "hero");
  wireVideoToggle("howItWorksVideo", "howItWorksVideoToggle", "howItWorksVideoIcon", "workflow");
  wireVideoToggle("benefitsVideo", "benefitsVideoToggle", "benefitsVideoIcon", "benefits");
  wireHowItWorksSteps();
  wireBenefitsSteps();
  wireExploreTabs();
})();
