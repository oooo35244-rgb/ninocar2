const container = document.getElementById("products");
const modal = document.getElementById("lightboxModal");
const mainImg = document.getElementById("lightboxMain");
const thumbs = document.getElementById("lightboxThumbs");

// Variables to track current image index and images array
let currentImages = [];
let currentIndex = 0;

// Fetch products and create cards
fetch("/products")
  .then(res => res.json())
  .then(products => {
    products.forEach(product => {
      const productDiv = document.createElement("div");
      productDiv.classList.add("product");

      productDiv.innerHTML = `
        <h2>${product.name}</h2>
        <p>${product.description}</p>
        <div class="image-container">
          <button class="arrow left-arrow">&lt;</button>
          <div class="image-slider"></div>
          <button class="arrow right-arrow">&gt;</button>
        </div>
      `;
      container.appendChild(productDiv);

      const slider = productDiv.querySelector(".image-slider");
      const leftArrow = productDiv.querySelector(".left-arrow");
      const rightArrow = productDiv.querySelector(".right-arrow");

      product.images.forEach(imgSrc => {
        const img = document.createElement("img");
        img.src = imgSrc;
        slider.appendChild(img);

        // Open lightbox with bigger thumbnails
        img.addEventListener("click", () => openLightbox(product.images, product.images.indexOf(imgSrc)));
      });

      let scrollPos = 0;
      const scrollAmount = 220;

      function updateArrows() {
        const maxScroll = slider.scrollWidth - slider.clientWidth;
        leftArrow.disabled = scrollPos <= 0;
        rightArrow.disabled = scrollPos >= maxScroll;
      }

      setTimeout(updateArrows, 50);

      leftArrow.addEventListener("click", () => {
        scrollPos -= scrollAmount;
        if(scrollPos < 0) scrollPos = 0;
        slider.scrollTo({ left: scrollPos, behavior: 'smooth' });
        setTimeout(updateArrows, 300);
      });

      rightArrow.addEventListener("click", () => {
        const maxScroll = slider.scrollWidth - slider.clientWidth;
        scrollPos += scrollAmount;
        if(scrollPos > maxScroll) scrollPos = maxScroll;
        slider.scrollTo({ left: scrollPos, behavior: 'smooth' });
        setTimeout(updateArrows, 300);
      });
    });
  });

// Lightbox functions
function openLightbox(images, currentIndex) {
  modal.style.display = "block";
  thumbs.innerHTML = "";
  
  // Store current images and index for navigation
  currentImages = images;
  currentIndex = currentIndex;

  // Create navigation arrows for the modal
  if (!document.getElementById('modal-left-arrow')) {
    const leftArrow = document.createElement('div');
    leftArrow.id = 'modal-left-arrow';
    leftArrow.className = 'modal-arrow modal-arrow-left';
    leftArrow.innerHTML = '&lt;';
    leftArrow.addEventListener('click', navigateLeft);
    modal.querySelector('.modal-content').appendChild(leftArrow);
  }
  
  if (!document.getElementById('modal-right-arrow')) {
    const rightArrow = document.createElement('div');
    rightArrow.id = 'modal-right-arrow';
    rightArrow.className = 'modal-arrow modal-arrow-right';
    rightArrow.innerHTML = '&gt;';
    rightArrow.addEventListener('click', navigateRight);
    modal.querySelector('.modal-content').appendChild(rightArrow);
  }

  images.forEach((src, i) => {
    const thumb = document.createElement("img");
    thumb.src = src;
    thumb.style.width = "200px";  // ~250% bigger
    thumb.style.height = "150px";
    if (i === currentIndex) {
      mainImg.src = src;
      thumb.classList.add("active");
    }
    thumb.addEventListener("click", () => {
      mainImg.src = src;
      currentIndex = i;
      document.querySelectorAll("#lightboxThumbs img").forEach(img => img.classList.remove("active"));
      thumb.classList.add("active");
    });
    thumbs.appendChild(thumb);
  });

  // Make main image smaller to show thumbnails
  mainImg.style.width = "80%";
  mainImg.style.maxHeight = "70vh";
  
  // Add keyboard navigation
  document.addEventListener('keydown', handleKeyDown);
}

function navigateLeft() {
  if (currentImages.length === 0) return;
  
  currentIndex = (currentIndex - 1 + currentImages.length) % currentImages.length;
  updateLightboxImage();
}

function navigateRight() {
  if (currentImages.length === 0) return;
  
  currentIndex = (currentIndex + 1) % currentImages.length;
  updateLightboxImage();
}

function updateLightboxImage() {
  mainImg.src = currentImages[currentIndex];
  
  // Update active thumbnail
  document.querySelectorAll("#lightboxThumbs img").forEach((img, i) => {
    if (i === currentIndex) {
      img.classList.add("active");
    } else {
      img.classList.remove("active");
    }
  });
}

function handleKeyDown(e) {
  if (modal.style.display !== 'block') return;
  
  if (e.key === 'ArrowLeft') {
    navigateLeft();
  } else if (e.key === 'ArrowRight') {
    navigateRight();
  } else if (e.key === 'Escape') {
    closeLightbox();
  }
}

function closeLightbox() {
  modal.style.display = "none";
  document.removeEventListener('keydown', handleKeyDown);
}

// Close modal if clicking outside image
modal.addEventListener("click", e => {
  if (e.target === modal || e.target.classList.contains('close')) {
    closeLightbox();
  }
});