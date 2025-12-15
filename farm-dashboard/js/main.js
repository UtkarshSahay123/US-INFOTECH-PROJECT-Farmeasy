// Simple auth guard: redirect to farmer login if not authenticated
try {
  if (!localStorage.getItem("currentFarmer")) {
    window.location.href = "../fauth/flogin.html";
  }
} catch (e) {
  // If storage is not accessible, also redirect
  window.location.href = "../fauth/flogin.html";
}

// Initialize all functionality when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  console.log("[v0] AgriAI Dashboard initialized")

  // Add smooth scroll behavior for all anchor links
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", function (e) {
      const href = this.getAttribute("href")
      if (href !== "#" && document.querySelector(href)) {
        e.preventDefault()
        document.querySelector(href).scrollIntoView({ behavior: "smooth" })
      }
    })
  })
})
