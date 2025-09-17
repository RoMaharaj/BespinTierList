document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("entry-form");
  const template = document.getElementById("tier-card-template");
  const photoInput = document.getElementById("photo");
  const photoPreview = document.getElementById("photo-preview");
  const photoPreviewImage = document.getElementById("photo-preview-image");

  if (!form || !template) {
    return;
  }

  const tierLists = {};
  document.querySelectorAll(".tier-column").forEach((column) => {
    const tier = column.dataset.tier;
    const list = column.querySelector(".tier-list");
    if (tier && list) {
      tierLists[tier] = list;
    }
  });

  const trendOptions = Array.from(form.querySelectorAll(".trend-option"));
  const trendInputs = Array.from(form.querySelectorAll('input[name="trend"]'));

  const STORAGE_KEY = "bespin-tier-entries";

  function loadStoredEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    } catch (error) {
      console.warn("Unable to load saved tier entries", error);
    }
    return {};
  }

  function persistEntries(entries) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch (error) {
      console.warn("Unable to save tier entries", error);
    }
  }

  const storedEntries = loadStoredEntries();

  function ensureTierEntries(tier) {
    if (!storedEntries[tier]) {
      storedEntries[tier] = [];
    }
    return storedEntries[tier];
  }

  function removeEntryFromStorage(entryId) {
    if (!entryId) {
      return;
    }
    let didChange = false;
    Object.keys(storedEntries).forEach((tier) => {
      const entries = storedEntries[tier];
      if (!Array.isArray(entries)) {
        return;
      }
      const index = entries.findIndex((item) => item.id === entryId);
      if (index !== -1) {
        entries.splice(index, 1);
        didChange = true;
      }
      if (entries.length === 0) {
        delete storedEntries[tier];
      }
    });
    if (didChange) {
      persistEntries(storedEntries);
    }
  }

  function generateEntryId() {
    return `entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function removeCard(card) {
    if (!card) {
      return;
    }
    const entryId = card.dataset.entryId;
    removeEntryFromStorage(entryId);
    card.remove();
  }

  let previewDataUrl = "";

  function updateTrendSelectionState() {
    trendOptions.forEach((option) => {
      const input = option.querySelector('input[name="trend"]');
      option.classList.toggle("is-selected", Boolean(input && input.checked));
    });
  }

  function resetPhotoPreview() {
    previewDataUrl = "";
    if (photoPreview) {
      photoPreview.hidden = true;
    }
    if (photoPreviewImage) {
      photoPreviewImage.removeAttribute("src");
      photoPreviewImage.removeAttribute("alt");
    }
  }

  function showPhotoPreview(file) {
    if (!file || !file.type.startsWith("image/") || !photoPreviewImage || !photoPreview) {
      resetPhotoPreview();
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        previewDataUrl = reader.result;
        photoPreviewImage.src = reader.result;
        const label = form.name?.value?.trim() || "Selected player";
        photoPreviewImage.alt = `${label} preview photo`;
        photoPreview.hidden = false;
      }
    };
    reader.readAsDataURL(file);
  }

  function buildInitial(name) {
    const trimmed = name.trim();
    if (!trimmed) {
      return "?";
    }
    return trimmed.charAt(0).toUpperCase();
  }

  function createCard(entry) {
    const card = template.content.firstElementChild.cloneNode(true);
    card.dataset.entryId = entry.id || "";

    const photo = card.querySelector(".photo");
    if (photo) {
      photo.innerHTML = "";
      const initial = document.createElement("span");
      initial.className = "photo-initial";
      initial.textContent = buildInitial(entry.name);
      photo.appendChild(initial);
      photo.setAttribute("role", "img");
      photo.setAttribute(
        "aria-label",
        `${entry.name || "Unnamed hooper"} badge`
      );
    }

    const nameElement = card.querySelector(".card-name");
    if (nameElement) {
      nameElement.textContent = entry.name;
    }

    const trendElement = card.querySelector(".card-trend");
    if (trendElement) {
      const isDown = entry.trend === "down";
      trendElement.textContent = isDown ? "▼" : "▲";
      trendElement.dataset.trend = isDown ? "down" : "up";
      trendElement.setAttribute(
        "aria-label",
        `${entry.name} ${isDown ? "fell" : "rose"} in ranking`
      );
    }

    const removeButton = card.querySelector(".card-remove");
    if (removeButton) {
      removeButton.addEventListener("click", () => {
        removeCard(card);
      });
      removeButton.addEventListener("keydown", (event) => {
        if (["Enter", " ", "Space", "Spacebar"].includes(event.key)) {
          event.preventDefault();
          removeCard(card);
        }
      });
    }

    card.addEventListener("keydown", (event) => {
      if ((event.key === "Delete" || event.key === "Backspace") && event.target === card) {
        event.preventDefault();
        removeCard(card);
      }
    });

    return card;
  }

  function addEntry(entry, { persist = true, animate = true } = {}) {
    const tier = entry.tier && tierLists[entry.tier] ? entry.tier : "S";
    const entryWithDefaults = {
      ...entry,
      id: entry.id || generateEntryId(),
      tier,
    };
    const list = tierLists[tier];
    if (!list) {
      return;
    }
    const card = createCard(entryWithDefaults);
    card.dataset.tier = tier;
    if (animate) {
      card.classList.add("is-new");
    }
    list.appendChild(card);

    if (animate) {
      window.setTimeout(() => {
        card.classList.remove("is-new");
      }, 700);
    }

    if (persist) {
      const entries = ensureTierEntries(tier);
      const existingIndex = entries.findIndex((item) => item.id === entryWithDefaults.id);
      if (existingIndex !== -1) {
        entries.splice(existingIndex, 1);
      }
      entries.push({ ...entryWithDefaults });
      persistEntries(storedEntries);
    }

    return entryWithDefaults;
  }

  function handleSubmit(event) {
    event.preventDefault();

    const nameValue = form.name?.value?.trim() || "";
    if (!nameValue) {
      form.name?.focus();
      return;
    }

    let tierValue = (form.tier?.value || "S").toUpperCase();
    if (!tierLists[tierValue]) {
      tierValue = "S";
    }

    const selectedTrend = trendInputs.find((input) => input.checked);
    const trendValue = selectedTrend && selectedTrend.value === "down" ? "down" : "up";

    const file = photoInput?.files ? photoInput.files[0] : null;

    const finishSubmission = (imageSrc) => {
      const entry = {
        id: generateEntryId(),
        name: nameValue,
        tier: tierValue,
        trend: trendValue,
        imageSrc: imageSrc || "",
      };

      addEntry(entry, { persist: true, animate: true });

      form.reset();
      if (form.tier) {
        form.tier.value = "S";
      }
      const defaultTrend = form.querySelector('input[name="trend"][value="up"]');
      if (defaultTrend) {
        defaultTrend.checked = true;
      }
      updateTrendSelectionState();
      resetPhotoPreview();
      form.name?.focus();
    };

    if (file && file.type.startsWith("image/")) {
      if (previewDataUrl) {
        finishSubmission(previewDataUrl);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          previewDataUrl = reader.result;
          finishSubmission(reader.result);
        } else {
          finishSubmission("");
        }
      };
      reader.onerror = () => finishSubmission("");
      reader.readAsDataURL(file);
    } else {
      finishSubmission("");
    }
  }

  form.addEventListener("submit", handleSubmit);

  if (photoInput) {
    photoInput.addEventListener("change", () => {
      const file = photoInput.files ? photoInput.files[0] : null;
      if (file) {
        showPhotoPreview(file);
      } else {
        resetPhotoPreview();
      }
    });
  }

  form.name?.addEventListener("input", () => {
    if (!photoPreviewImage || photoPreview?.hidden) {
      return;
    }
    if (photoPreviewImage.getAttribute("src")) {
      const label = form.name?.value?.trim() || "Selected player";
      photoPreviewImage.alt = `${label} preview photo`;
    }
  });

  trendInputs.forEach((input) => {
    input.addEventListener("change", updateTrendSelectionState);
  });

  Object.keys(storedEntries).forEach((tier) => {
    const entries = storedEntries[tier];
    if (!Array.isArray(entries)) {
      return;
    }
    entries.forEach((entry) => {
      addEntry({ ...entry, tier }, { persist: false, animate: false });
    });
  });

  updateTrendSelectionState();
  resetPhotoPreview();
  form.name?.focus();
});
