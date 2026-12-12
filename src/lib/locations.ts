import type { District } from "./portal";

/** Demo mode only. Live mode loads the full list from Supabase (portal_locations). */
export const DEMO_DISTRICTS: District[] = [
  { code: "JPR", name: "Jaipur", name_hi: "जयपुर", ftp_folder: "Jaipur" },
  { code: "JRL", name: "Jaipur Rural", name_hi: "जयपुर ग्रामीण", ftp_folder: "JAIPUR RULAR" },
  { code: "DUD", name: "Dudu", name_hi: "दूदू", ftp_folder: "Dudu(Jaipur Rural)" },
  { code: "JDH", name: "Jodhpur", name_hi: "जोधपुर", ftp_folder: "JODHPUR" },
  { code: "KOT", name: "Kota", name_hi: "कोटा", ftp_folder: "Kota" },
  { code: "UDR", name: "Udaipur", name_hi: "उदयपुर", ftp_folder: "Udaipur" },
  { code: "AJM", name: "Ajmer", name_hi: "अजमेर", ftp_folder: "Ajmer" },
  { code: "BKN", name: "Bikaner", name_hi: "बीकानेर", ftp_folder: "BIKANER" },
  { code: "ALW", name: "Alwar", name_hi: "अलवर", ftp_folder: "ALWER" },
  { code: "SKR", name: "Sikar", name_hi: "सीकर", ftp_folder: "Sikar" },
  { code: "TNK", name: "Tonk", name_hi: "टोंक", ftp_folder: "TONK" },
  { code: "DAU", name: "Dausa", name_hi: "दौसा", ftp_folder: "Dausa" },
];
