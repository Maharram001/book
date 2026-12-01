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

  // Quick-pick times shown under the time field (24h, HH:MM).
  timeSlots: ["10:00", "13:00", "16:00", "19:00", "21:30"]
};
