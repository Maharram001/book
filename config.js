// ─────────────────────────────────────────────────────────────
//  Site settings — edit this file, nothing else is required.
// ─────────────────────────────────────────────────────────────
window.BOOKING_CONFIG = {
  ownerName: "Maharram",

  // Paste these from Supabase → Project Settings → API.
  // Leave them empty to run in demo mode (bookings stay in this browser only).
  supabaseUrl: "https://khfkifskyyilksmgdvvk.supabase.co",
  supabaseAnonKey: "sb_publishable_BiJ_sV_b0Qvw7XXuTIkSnA_e2SUACd0",

  // Only used in demo mode. In live mode the romantic password lives in the
  // database (see supabase.sql), so nobody can read it from the page source.
  demoPassword: "demo",

  friends: ["Amina", "Ilkin", "Rahman", "Kamal", "Zakir", "Cabrayil", "Sona", "Maksym"],
  romantic: ["Aleksandra"],

  // Default activity lists. Once the site is live you edit them from the dashboard instead.
  activities: [
    "Play GTA VI",
    "Watch Chungking Express",
    "Rave party",
    "Dinner",
    "Breakfast",
    "Coffee & a walk",
    "Cinema",
    "Board games",
    "Cook together",
    "Museum or gallery",
    "Gym session",
    "Day trip"
  ],
  romanticActivities: [
    "Dinner",
    "Breakfast",
    "Watch Chungking Express",
    "Rave party",
    "Coffee & a walk",
    "Cinema",
    "Cook together",
    "Museum or gallery",
    "Day trip"
  ],

  // Each person's pass colour: [background, text]. Anyone not listed (or "Other") gets one picked from their name.
  personColors: {
    Amina:      ["#ff8a3d", "#2a1000"],
    Ilkin:      ["#2f6bff", "#ffffff"],
    Rahman:     ["#18a072", "#ffffff"],
    Kamal:      ["#8b5cf6", "#ffffff"],
    Zakir:      ["#e5484d", "#ffffff"],
    Cabrayil:   ["#0ea5b7", "#ffffff"],
    Sona:       ["#c4b5fd", "#1e1048"],
    Maksym:     ["#26262b", "#f5f5f7"],
    Aleksandra: ["#ff3b6b", "#ffffff"]
  },

  // Holiday decorations: "auto" (Christmas Dec 1–26, New Year's Eve Dec 27–Jan 6),
  // or always "christmas", "newyear" or "off". Visitors can switch with the button in the header.
  holidayMode: "auto",

  // Quick-pick times shown under the time field (24h, HH:MM).
  timeSlots: ["10:00", "13:00", "16:00", "19:00", "21:30"]
};
