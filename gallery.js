
document.addEventListener("DOMContentLoaded", () => {
  const db = window.supabaseClient;
  const gallery = document.getElementById("galleryGrid");

  if (!gallery) return;

  const viewerStyle = document.createElement("style");
  viewerStyle.textContent = `
    .tibe-gallery-photo { cursor: zoom-in; }
    .tibe-gallery-viewer {
      position:fixed;inset:0;z-index:10050;
      display:none;align-items:center;justify-content:center;
      padding:18px;background:rgba(0,0,0,.94);
    }
    .tibe-gallery-viewer.open { display:flex; }
    .tibe-gallery-viewer img {
      display:block;max-width:94vw;max-height:88vh;
      width:auto;height:auto;object-fit:contain;
      border-radius:8px;
    }
    .tibe-gallery-viewer button {
      position:absolute;top:16px;right:18px;
      width:44px;height:44px;border-radius:50%;
      border:1px solid #d6ad62;background:#17130e;
      color:#f5d28c;font-size:28px;cursor:pointer;
    }
  `;
  document.head.appendChild(viewerStyle);

  const viewer = document.createElement("div");
  viewer.className = "tibe-gallery-viewer";
  viewer.innerHTML = `
    <button type="button" aria-label="Close photo">×</button>
    <img alt="TIBE Studio photo enlarged">
  `;
  document.body.appendChild(viewer);

  const viewerImage = viewer.querySelector("img");

  function openPhoto(src, alt) {
    viewerImage.src = src;
    viewerImage.alt = alt || "TIBE Studio photo";
    viewer.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closePhoto() {
    viewer.classList.remove("open");
    viewerImage.removeAttribute("src");
    document.body.style.overflow = "";
  }

  viewer.querySelector("button").addEventListener("click", closePhoto);

  viewer.addEventListener("click", event => {
    if (event.target === viewer) closePhoto();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closePhoto();
  });

  async function loadGallery() {
    gallery.innerHTML = "<p>Loading gallery...</p>";

    if (!db) {
      gallery.innerHTML =
        "<p>Connection error. Please check Supabase configuration.</p>";
      return;
    }

    const { data, error } = await db
      .from("gallery")
      .select("id, title, category, image_url, created_at")
      .eq("is_published", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Gallery error:", error);
      gallery.innerHTML =
        "<p>Could not load gallery. Please try again later.</p>";
      return;
    }

    if (!data || data.length === 0) {
      gallery.innerHTML =
        "<p>No published photos yet. Please visit again soon.</p>";
      return;
    }

    gallery.innerHTML = "";

    data.forEach(photo => {
      const card = document.createElement("article");
      card.style.cssText =
        "overflow:hidden;border-radius:12px;background:#1b1b1b;margin-bottom:16px;";

      const img = document.createElement("img");
      img.src = photo.image_url;
      img.alt = photo.title || "TIBE Studio photo";
      img.loading = "lazy";
      img.className = "tibe-gallery-photo";
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", "Open " + img.alt);
      img.style.cssText =
        "width:100%;height:260px;object-fit:cover;display:block;";

      img.onerror = () => {
        img.alt = "Image could not be loaded";
        img.style.display = "none";
      };

      img.addEventListener("click", () => {
        openPhoto(photo.image_url, img.alt);
      });

      img.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPhoto(photo.image_url, img.alt);
        }
      });

      const info = document.createElement("div");
      info.style.cssText = "padding:14px;";

      const title = document.createElement("h3");
      title.textContent = photo.title || "TIBE Studio";
      title.style.color = "#d9b65c";

      const category = document.createElement("p");
      category.textContent = photo.category || "Photography";
      category.style.color = "#bbb";

      info.append(title, category);
      card.append(img, info);
      gallery.appendChild(card);
    });
  }

  loadGallery();
});
