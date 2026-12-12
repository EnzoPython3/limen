// Donate / payment settings. Not set yet.
// Nothing is shown until `enabled` is true and a method has an https link.
// Each method opens its link in a new tab. The extension does not collect
// payment details. Leave `enabled` false and `methods` empty until a public
// link is chosen.
globalThis.LimenDonateConfig = {
  enabled: false,
  recipient: "",
  message: "Limen is free. If it helps your trading, you can support its upkeep.",
  methods: [],
};
