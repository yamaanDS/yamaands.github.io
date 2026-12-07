/* What the dashboard can edit, and how. Adding a field here makes it
   appear in the editor; the public site reads the same names. */
(function () {
  const t = (key, label, o) => Object.assign({ key, label, type: "text" }, o || {});
  const area = (key, label, o) => t(key, label, Object.assign({ type: "textarea" }, o));
  const listF = (key, label, o) => t(key, label, Object.assign({ type: "list", help: "One per line." }, o));
  const image = (key, label, o) => t(key, label, Object.assign({ type: "image" }, o));
  const file = (key, label, o) => t(key, label, Object.assign({ type: "file" }, o));
  const url = (key, label, o) => t(key, label, Object.assign({ type: "url" }, o));
  const iconSel = (key, label) => t(key, label, { type: "icon" });

  window.ADMIN_SCHEMA = {
    tabs: [
      { id: "profile", label: "Profile & hero", kind: "object", path: "profile",
        intro: "Your name, the big hero at the top, contact details and about text.",
        groups: [
          { title: "Hero (top of the page)", fields: [
            t("greeting", "Small line above the name", { max: 40 }),
            t("heroLine1", "Big name, line 1", { required: true, max: 24 }),
            t("heroLine2", "Big name, line 2", { max: 24 }),
            t("heroLine3", "Big name, line 3 (optional)", { max: 24 }),
            area("heroSubtitle", "Line under the name", { max: 160, rows: 2 }),
            area("heroTagline", "Statement on the right (desktop)", { max: 80, rows: 2, help: "Press Enter for a line break." }),
            t("ctaLabel", "Button text", { max: 30 }),
            t("ctaLink", "Button link", { max: 300, help: "#contact scrolls to the contact section." }),
            image("heroPhoto", "Hero photo", { folder: "profile" }),
            t("heroPhotoMode", "Photo style", { type: "select", options: [["natural", "Natural colours, soft edges (normal photo)"], ["blend", "Orange-tinted, blended into the glow"], ["cutout", "Cut-out PNG with transparent background"]] }),
            t("logoMark", "Logo letter(s)", { max: 2 }),
          ]},
          { title: "Identity & contact", fields: [
            t("name", "Full name", { required: true, max: 80 }),
            area("role", "Professional title", { max: 200, rows: 2 }),
            t("email", "Email", { type: "email", max: 120 }),
            t("phone", "Phone (optional)", { max: 30 }),
            t("location", "Location", { max: 80 }),
            t("university", "University", { max: 120 }),
            t("department", "Department", { max: 120 }),
            file("cv", "CV (PDF)", { folder: "cv", accept: "application/pdf" }),
          ]},
          { title: "About section", fields: [
            image("photo", "About photo", { folder: "profile" }),
            area("bio", "Bio", { max: 2000, rows: 6, help: "Leave an empty line between paragraphs." }),
            area("summary", "Short summary (used if bio is empty)", { max: 1200, rows: 4 }),
            area("careerGoals", "Where I'm headed", { max: 800, rows: 3 }),
            area("philosophy", "Quote", { max: 300, rows: 2 }),
          ]},
          { title: "Sound", fields: [
            t("soundEnabled", "Music + Enter screen (visitors click Enter, then music plays)", { type: "bool" }),
            t("uiSounds", "Soft hover / click sounds", { type: "bool" }),
            file("music", "Background music (MP3, loops quietly, swells while scrolling)", { folder: "audio", accept: "audio/mpeg", help: "Keep it short (1–3 min loops) and under 10 MB. Only use music you have the right to publish." }),
            t("musicVolume", "Music volume", { type: "select", options: [["0.06", "Very quiet"], ["0.12", "Quiet (recommended)"], ["0.2", "Medium"], ["0.3", "Louder"]] }),
          ]},
          { title: "Contact section", fields: [
            t("contactHeading", "Big heading", { max: 60 }),
            area("contactIntro", "Intro text", { max: 400, rows: 2 }),
          ]},
        ] },

      { id: "sections", label: "Sections & order", kind: "sections",
        intro: "Show, hide, rename and reorder the parts of the page. Add your own sections with text and cards." },

      { id: "stats", label: "Stats strip", kind: "list", path: "stats", titleKey: "label", subKey: "value",
        intro: "The numbers in the grey strip under the hero. Three works best.",
        fields: [t("value", "Number / value", { required: true, max: 12 }), t("label", "Label", { required: true, max: 40 })] },

      { id: "projects", label: "Projects", kind: "list", path: "projects", titleKey: "title", subKey: "category", featureKey: "featured", thumbKey: "image",
        intro: "Order here is the order on the site. ★ marks a featured project (shown in the large cards).",
        fields: [
          t("title", "Title", { required: true, max: 200 }),
          t("category", "Category (used for the filter buttons)", { max: 60 }),
          t("date", "Date / year", { max: 30 }),
          t("featured", "Featured", { type: "bool" }),
          image("image", "Cover image", { folder: "projects" }),
          area("description", "Short description", { required: true, max: 600, rows: 3 }),
          area("problem", "Problem", { max: 1500, rows: 3 }),
          area("contribution", "My contribution", { max: 1500, rows: 3 }),
          area("methodology", "Methodology", { max: 2000, rows: 3 }),
          area("results", "Results", { max: 2500, rows: 3 }),
          listF("tools", "Tools"),
          file("report", "Report (PDF or image)", { folder: "reports", accept: "application/pdf,image/*" }),
          url("github", "GitHub / external link"),
          url("demo", "Live demo link"),
        ] },

      { id: "experience", label: "Experience", kind: "list", path: "experience", titleKey: "title", subKey: "organization", thumbKey: "image",
        fields: [
          t("title", "Job title", { required: true, max: 120 }),
          t("organization", "Organisation", { required: true, max: 160 }),
          t("type", "Type (internship, full-time…)", { max: 40 }),
          t("start", "Start", { max: 30 }), t("end", "End", { max: 30 }),
          t("location", "Location", { max: 80 }),
          image("image", "Photo", { folder: "experience" }),
          listF("responsibilities", "What I did"),
          listF("achievements", "Outcomes"),
          listF("skills", "Skills"),
        ] },

      { id: "education", label: "Education", kind: "list", path: "education", titleKey: "degree", subKey: "institution",
        fields: [
          t("degree", "Degree", { required: true, max: 160 }),
          t("institution", "Institution", { required: true, max: 160 }),
          t("start", "Start", { max: 30 }), t("end", "End", { max: 30 }),
          t("grade", "Grade / CGPA", { max: 40 }),
          t("location", "Location", { max: 80 }),
          area("description", "Description", { max: 1500, rows: 3 }),
          listF("coursework", "Coursework"),
        ] },

      { id: "activities", label: "Leadership", kind: "list", path: "activities", titleKey: "title", subKey: "organization", thumbKey: "image",
        fields: [
          t("title", "Title", { required: true, max: 140 }),
          t("organization", "Organisation", { max: 140 }),
          t("role", "Role", { max: 80 }),
          t("date", "Date", { max: 30 }),
          t("status", "Status", { type: "select", options: [["", "(none)"], ["Completed", "Completed"], ["Ongoing", "Ongoing"]] }),
          t("location", "Location", { max: 80 }),
          area("description", "Description", { max: 1200, rows: 3 }),
          listF("skills", "Skills"),
          image("image", "Photo", { folder: "activities" }),
          file("certificate", "Certificate (image or PDF)", { folder: "certificates", accept: "application/pdf,image/*" }),
          url("link", "Link"),
        ] },

      { id: "focus", label: "Focus areas", kind: "list", path: "focus", titleKey: "title",
        intro: "The icon cards under “What I focus on”.",
        fields: [t("title", "Title", { required: true, max: 60 }), iconSel("icon", "Icon"), area("description", "Description (optional)", { max: 240, rows: 2 })] },

      { id: "skills", label: "Skills", kind: "list", path: "skillGroups", titleKey: "category",
        fields: [t("category", "Group name", { required: true, max: 60 }), listF("skills", "Skills")] },

      { id: "achievements", label: "Achievements", kind: "list", path: "achievements", titleKey: "title", subKey: "organization", thumbKey: "image",
        fields: [
          t("title", "Title", { required: true, max: 160 }),
          t("organization", "Organisation", { max: 160 }),
          t("date", "Date", { max: 30 }),
          area("description", "Description", { max: 1000, rows: 3 }),
          image("image", "Image", { folder: "achievements" }),
          url("link", "Link"),
        ] },

      { id: "certifications", label: "Certifications", kind: "list", path: "certifications", titleKey: "name", subKey: "issuer", thumbKey: "image",
        fields: [
          t("name", "Name", { required: true, max: 160 }),
          t("highlight", "Gold highlight (key strength, shown as a large glowing card)", { type: "bool" }),
          t("issuer", "Issuer", { max: 120 }),
          t("date", "Date", { max: 30 }),
          t("credentialId", "Credential ID", { max: 80 }),
          image("image", "Certificate image", { folder: "certificates" }),
          url("verifyLink", "Verification link"),
        ] },

      { id: "social", label: "Social links", kind: "list", path: "social", titleKey: "label", subKey: "url",
        fields: [
          t("label", "Name", { required: true, max: 40 }),
          t("icon", "Icon", { type: "select", options: [["linkedin", "LinkedIn"], ["github", "GitHub"], ["email", "Email"], ["facebook", "Facebook"], ["x", "X / Twitter"], ["phone", "Phone"], ["link", "Other link"]] }),
          url("url", "Link", { required: true, help: "https://… or mailto:you@example.com" }),
        ] },

      { id: "media", label: "Media library", kind: "media", intro: "Everything you have uploaded. Copy a link, or delete files you no longer use." },
      { id: "history", label: "History & backup", kind: "history" },
    ],

    // custom section card fields
    customItem: [
      t("title", "Title", { required: true, max: 120 }),
      area("text", "Text", { max: 800, rows: 3 }),
      iconSel("icon", "Icon (used when there's no image)"),
      image("image", "Image", { folder: "sections" }),
      url("link", "Link"),
    ],

    sectionTypes: {
      stats: "Stats strip", about: "About", focus: "Focus areas", experience: "Experience",
      activities: "Leadership", featured: "Featured projects", projects: "All projects",
      education: "Education", skills: "Skills", recognition: "Achievements & certifications",
      contact: "Contact", custom: "Custom section",
    },
  };
})();
