const productList = document.getElementById("productList");
const productForm = document.getElementById("productForm");
const editForm = document.getElementById("editForm");
const editName = document.getElementById("editName");
const editDesc = document.getElementById("editDesc");
const editImages = document.getElementById("editImages");
const existingImagesContainer = document.getElementById("existingImages");
const cancelEdit = document.getElementById("cancelEdit");
const logoutBtn = document.getElementById("logoutBtn");

let currentProduct = null;

// Check authentication status
async function checkAuth() {
  try {
    const response = await fetch("/auth/status");
    const data = await response.json();
    
    if (!data.authenticated) {
      window.location.href = "/login.html";
      return false;
    }
    
    return true;
  } catch (error) {
    console.error("Auth check failed:", error);
    window.location.href = "/login.html";
    return false;
  }
}

// Logout function
async function logout() {
  try {
    await fetch("/logout", { method: "POST" });
    window.location.href = "/login.html";
  } catch (error) {
    console.error("Logout error:", error);
    window.location.href = "/login.html";
  }
}

// Handle authentication errors
function handleAuthError(error) {
  console.error("Auth error:", error);
  if (error.message.includes("401") || error.message.includes("403")) {
    alert("Sessione scaduta. Effettuare nuovamente l'accesso.");
    logout();
  } else {
    throw error;
  }
}

// Load products
async function loadProducts() {
  const isAuthenticated = await checkAuth();
  if (!isAuthenticated) return;
  
  try {
    const response = await fetch("/products");
    if (!response.ok) throw new Error("Server error: " + response.status);
    
    const products = await response.json();
    
    // Cache products for edit form
    localStorage.setItem('cachedProducts', JSON.stringify(products));
    
    productList.innerHTML = "";
    if (products.length === 0) {
      productList.innerHTML = "<p>Nessun prodotto trovato.</p>";
      return;
    }
    
    products.forEach(p => {
      const div = document.createElement("div");
      div.className = "product-card";

      const imagesDiv = document.createElement("div");
      imagesDiv.classList.add("product-images");
      p.images.forEach(src => {
        const img = document.createElement("img");
        img.src = src;
        img.alt = p.name;
        imagesDiv.appendChild(img);
      });

      const infoDiv = document.createElement("div");
      infoDiv.classList.add("product-info");
      infoDiv.innerHTML = `<h3>${p.name}</h3><p>${p.description}</p>`;

      const actionsDiv = document.createElement("div");
      actionsDiv.classList.add("product-actions");

      const editBtn = document.createElement("button");
      editBtn.textContent = "Modifica";
      editBtn.addEventListener("click", () => openEditForm(p));

      const deleteBtn = document.createElement("button");
      deleteBtn.textContent = "Elimina";
      deleteBtn.addEventListener("click", () => {
        if (!confirm("Sei sicuro di voler eliminare questo prodotto?")) return;
        
        fetch(`/delete-product/${p.id}`, { method: "DELETE" })
          .then(res => {
            if (res.status === 401 || res.status === 403) {
              throw new Error("Authentication required");
            }
            if (!res.ok) throw new Error("Server error: " + res.status);
            return res.json();
          })
          .then(data => {
            alert(data.message);
            loadProducts();
          })
          .catch(err => {
            handleAuthError(err);
          });
      });

      actionsDiv.append(editBtn, deleteBtn);
      div.append(infoDiv, imagesDiv, actionsDiv);
      productList.appendChild(div);
    });
  } catch (err) {
    console.error("Load products error:", err);
    alert("Errore nel caricamento prodotti: " + err.message);
  }
}

// Add new product
productForm.addEventListener("submit", e => {
  e.preventDefault();
  const formData = new FormData(productForm);
  
  // Show loading state
  const submitBtn = productForm.querySelector('button[type="submit"]');
  const originalText = submitBtn.textContent;
  submitBtn.textContent = "Caricamento...";
  submitBtn.disabled = true;
  
  fetch("/add-product", { method: "POST", body: formData })
    .then(res => {
      if (res.status === 401 || res.status === 403) {
        throw new Error("Authentication required");
      }
      if (!res.ok) throw new Error("Server error: " + res.status);
      return res.json();
    })
    .then(data => {
      alert(data.message);
      productForm.reset();
      loadProducts();
    })
    .catch(err => {
      handleAuthError(err);
    })
    .finally(() => {
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    });
});

// Cancel edit
cancelEdit.addEventListener("click", () => {
  editForm.style.display = "none";
  currentProduct = null;
});

// Open edit form
function openEditForm(product) {
  currentProduct = product;
  editName.value = product.name;
  editDesc.value = product.description;
  editImages.value = "";
  
  // Display existing images with remove option
  existingImagesContainer.innerHTML = "";
  product.images.forEach((src, index) => {
    const imgContainer = document.createElement("div");
    imgContainer.className = "image-container";
    
    const img = document.createElement("img");
    img.src = src;
    img.style.width = "80px";
    img.style.height = "60px";
    img.style.objectFit = "cover";
    img.style.borderRadius = "4px";
    
    const removeBtn = document.createElement("button");
    removeBtn.className = "image-remove-btn";
    removeBtn.textContent = "×";
    removeBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (confirm("Rimuovere questa immagine?")) {
        removeImage(product.id, index);
      }
    };
    
    imgContainer.appendChild(img);
    imgContainer.appendChild(removeBtn);
    existingImagesContainer.appendChild(imgContainer);
  });
  
  editForm.style.display = "block";
  editForm.scrollIntoView({ behavior: 'smooth' });
}

// Edit form submission
editForm.addEventListener("submit", (e) => {
  e.preventDefault();
  
  if (!currentProduct) return;
  
  const formData = new FormData();
  formData.append("name", editName.value);
  formData.append("description", editDesc.value);
  
  // Append new images
  const files = editImages.files;
  for (let i = 0; i < files.length; i++) {
    formData.append("newImages", files[i]);
  }
  
  // Show loading state
  const submitBtn = editForm.querySelector('button[type="submit"]');
  const originalText = submitBtn.textContent;
  submitBtn.textContent = "Caricamento...";
  submitBtn.disabled = true;
  
  fetch(`/update-product/${currentProduct.id}`, {
    method: "POST",
    body: formData
  })
    .then(res => {
      if (res.status === 401 || res.status === 403) {
        throw new Error("Authentication required");
      }
      if (!res.ok) throw new Error("Server error: " + res.status);
      return res.json();
    })
    .then(data => {
      alert(data.message);
      editForm.style.display = "none";
      currentProduct = null;
      loadProducts();
    })
    .catch(err => {
      handleAuthError(err);
    })
    .finally(() => {
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    });
});

// Remove individual image
function removeImage(productId, imageIndex) {
  if (!confirm("Sei sicuro di voler rimuovere questa immagine?")) return;
  
  fetch(`/remove-image/${productId}/${imageIndex}`, { 
    method: "DELETE" 
  })
    .then(res => {
      if (res.status === 401 || res.status === 403) {
        throw new Error("Authentication required");
      }
      if (!res.ok) {
        return res.json().then(errorData => {
          throw new Error(errorData.error || `Server error: ${res.status}`);
        }).catch(() => {
          throw new Error(`Server error: ${res.status}`);
        });
      }
      return res.json();
    })
    .then(data => {
      alert(data.message);
      // Refresh the edit form if it's open
      if (editForm.style.display === "block" && currentProduct && currentProduct.id === productId) {
        const products = JSON.parse(localStorage.getItem('cachedProducts') || '[]');
        const updatedProduct = products.find(p => p.id === productId);
        if (updatedProduct) openEditForm(updatedProduct);
      }
      loadProducts();
    })
    .catch(err => {
      handleAuthError(err);
    });
}

// Add logout button event listener
logoutBtn.addEventListener("click", logout);

// Initial load with auth check
checkAuth().then(isAuthenticated => {
  if (isAuthenticated) {
    loadProducts();
  }
});