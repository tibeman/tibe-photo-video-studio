
document.addEventListener("DOMContentLoaded", () => {
  const db = window.supabaseClient;
  const gallery = document.getElementById("galleryGrid");
  if (!gallery) return;

  let visitorId;
  try {
    visitorId = localStorage.getItem("tibe_visitor_id");
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem("tibe_visitor_id", visitorId);
    }
  } catch (e) {
    visitorId = "visitor-" + Date.now();
  }

  const style = document.createElement("style");
  style.textContent = `
    .tibe-gallery-photo{cursor:zoom-in}
    .tibe-gallery-viewer{
      position:fixed;inset:0;z-index:10050;
      display:none;align-items:center;justify-content:center;
      padding:16px;background:rgba(0,0,0,.96);overflow:auto
    }
    .tibe-gallery-viewer.open{display:flex}
    .tibe-viewer-content{
      width:min(96vw,760px);max-height:96vh;overflow:auto;
      text-align:center;padding:12px;background:#111;
      border:1px solid #5d4828;border-radius:14px
    }
    .tibe-gallery-viewer img{
      display:block;max-width:100%;max-height:58vh;
      width:auto;height:auto;object-fit:contain;
      margin:0 auto 12px;border-radius:8px
    }
    .tibe-viewer-close{
      position:fixed;top:12px;right:14px;
      width:44px;height:44px;border-radius:50%;
      border:1px solid #d6ad62;background:#17130e;
      color:#f5d28c;font-size:28px;cursor:pointer
    }
    .tibe-photo-actions{
      display:flex;justify-content:center;gap:10px;
      flex-wrap:wrap;margin:10px 0
    }
    .tibe-photo-actions button,.tibe-comment-form button{
      border:1px solid #b18a4b;background:#211b12;
      color:#f5d28c;border-radius:9px;padding:10px 14px;
      font-weight:700;cursor:pointer
    }
    .tibe-comment-area{
      margin:12px auto 0;max-width:560px;
      text-align:left;color:#eee
    }
    .tibe-comment-area h3{color:#d6ad62;font-size:16px}
    .tibe-comment-form input,.tibe-comment-form textarea{
      display:block;width:100%;box-sizing:border-box;
      margin:7px 0;padding:11px;border:1px solid #514737;
      border-radius:8px;background:#090909;color:white
    }
    .tibe-comment-form textarea{min-height:65px}
    .tibe-comment-list{max-height:150px;overflow:auto}
    .tibe-comment-item{
      padding:8px;border-bottom:1px solid #333;font-size:13px
    }
    .tibe-feedback{
      min-height:20px;color:#d6ad62;font-size:12px;
      text-align:center
    }
  `;
  document.head.appendChild(style);

  const viewer = document.createElement("div");
  viewer.className = "tibe-gallery-viewer";
  viewer.innerHTML = `
    <button class="tibe-viewer-close" type="button">×</button>
    <section class="tibe-viewer-content">
      <img alt="TIBE Studio photo">
      <div class="tibe-photo-actions">
        <button class="tibe-like-button" type="button">
          ❤️ Like <span>0</span>
        </button>
        <button class="tibe-view-count" type="button" disabled>
          👁️ Views <span>0</span>
        </button>
      </div>
      <div class="tibe-comment-area">
        <h3>💬 Comments</h3>
        <div class="tibe-comment-list"></div>
        <form class="tibe-comment-form">
          <input name="name" maxlength="40"
            placeholder="Your name" required>
          <textarea name="comment" maxlength="500"
            placeholder="Write a comment..." required></textarea>
          <button type="submit">Send comment</button>
        </form>
        <p class="tibe-feedback"></p>
      </div>
    </section>
  `;
  document.body.appendChild(viewer);

  const viewerImage = viewer.querySelector("img");
  const likeButton = viewer.querySelector(".tibe-like-button");
  const viewCount = viewer.querySelector(".tibe-view-count");
  const commentList = viewer.querySelector(".tibe-comment-list");
  const commentForm = viewer.querySelector(".tibe-comment-form");
  const feedback = viewer.querySelector(".tibe-feedback");
  let activePhoto = null;

  async function refreshCounts(photoId) {
    try {
      const [likes, views] = await Promise.all([
        db.from("photo_likes")
          .select("*", { count: "exact", head: true })
          .eq("gallery_id", photoId),
        db.from("studio_analytics")
          .select("*", { count: "exact", head: true })
          .eq("gallery_id", photoId)
          .eq("event_type", "photo_view")
      ]);

      if (likes.error) throw likes.error;
      if (views.error) throw views.error;

      likeButton.querySelector("span").textContent =
        likes.count || 0;
      viewCount.querySelector("span").textContent =
        views.count || 0;
    } catch (error) {
      console.error(error);
      feedback.textContent = "Counts could not be loaded.";
    }
  }

  async function loadComments(photoId) {
    commentList.replaceChildren();
    try {
      const { data, error } = await db
        .from("photo_comments")
        .select("display_name,comment_text,created_at")
        .eq("gallery_id", photoId)
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(30);

      if (error) throw error;

      if (!data || !data.length) {
        commentList.textContent = "No approved comments yet.";
        return;
      }

      data.forEach(item => {
        const row = document.createElement("div");
        row.className = "tibe-comment-item";

        const name = document.createElement("strong");
        name.textContent = item.display_name + ": ";

        const message = document.createElement("span");
        message.textContent = item.comment_text;

        row.append(name, message);
        commentList.appendChild(row);
      });
    } catch (error) {
      console.error(error);
      commentList.textContent =
        "Comments are temporarily unavailable.";
    }
  }

  async function openPhoto(photo) {
    activePhoto = photo;
    feedback.textContent = "";
    viewerImage.src = photo.image_url;
    viewerImage.alt = photo.title || "TIBE Studio photo";
    viewer.classList.add("open");
    document.body.style.overflow = "hidden";

    likeButton.disabled = true;
    likeButton.innerHTML = "❤️ Like <span>0</span>";

    try {
      const { data, error } = await db
        .from("photo_likes")
        .select("gallery_id")
        .eq("gallery_id", photo.id)
        .eq("visitor_id", visitorId)
        .limit(1);

      if (error) throw error;

      const alreadyLiked = data && data.length > 0;
      likeButton.disabled = alreadyLiked;
      likeButton.innerHTML = alreadyLiked
        ? "❤️ Liked <span>0</span>"
        : "❤️ Like <span>0</span>";

      await refreshCounts(photo.id);
    } catch (error) {
      console.error(error);
      likeButton.disabled = false;
      feedback.textContent = "Like status could not be checked.";
    }

    loadComments(photo.id);

    try {
      const { error } = await db.from("studio_analytics").insert({
        event_type: "photo_view",
        gallery_id: photo.id,
        visitor_id: visitorId
      });
      if (error) throw error;
      await refreshCounts(photo.id);
    } catch (error) {
      console.error("View record error:", error);
    }
  }

  async function closePhoto() {
    viewer.classList.remove("open");
    viewerImage.removeAttribute("src");
    document.body.style.overflow = "";
    activePhoto = null;
  }

  likeButton.addEventListener("click", async () => {
    if (!activePhoto || !db || likeButton.disabled) return;

    likeButton.disabled = true;
    try {
      const { error } = await db.from("photo_likes").insert({
        gallery_id: activePhoto.id,
        visitor_id: visitorId
      });
      if (error) throw error;

      likeButton.innerHTML = "❤️ Liked <span>0</span>";
      feedback.textContent = "Thank you for liking this photo!";
      await refreshCounts(activePhoto.id);
    } catch (error) {
      console.error(error);
      feedback.textContent =
        "Like could not be saved. Please try again.";
      likeButton.disabled = false;
    }
  });

  commentForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!activePhoto || !db) return;

    const name = commentForm.elements.name.value.trim();
    const comment = commentForm.elements.comment.value.trim();
    if (!name || !comment) return;

    const submit = commentForm.querySelector("button");
    submit.disabled = true;
    feedback.textContent = "Sending comment...";

    try {
      const { error } = await db.from("photo_comments").insert({
        gallery_id: activePhoto.id,
        display_name: name,
        comment_text: comment,
        status: "pending"
      });

      if (error) throw error;

      commentForm.reset();
      feedback.textContent =
        "Comment sent. It will appear after admin approval.";
    } catch (error) {
      console.error(error);
      feedback.textContent =
        "Comment could not be sent. Please try again.";
    } finally {
      submit.disabled = false;
    }
  });

  viewer.querySelector(".tibe-viewer-close")
    .addEventListener("click", closePhoto);

  viewer.addEventListener("click", event => {
    if (event.target === viewer) closePhoto();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closePhoto();
  });

  async function loadGallery() {
    gallery.innerHTML = "<p>Loading gallery...</p>";

    if (!db) {
      gallery.innerHTML = "<p>Connection error.</p>";
      return;
    }

    const { data, error } = await db.from("gallery")
      .select("id,title,category,image_url,created_at")
      .eq("is_published", true)
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      gallery.innerHTML = "<p>Could not load gallery.</p>";
      return;
    }

    if (!data || !data.length) {
      gallery.innerHTML = "<p>No published photos yet.</p>";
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
      img.style.cssText =
        "width:100%;height:260px;object-fit:cover;display:block;";

      img.addEventListener("click", () => openPhoto(photo));

      img.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPhoto(photo);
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
