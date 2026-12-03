// Word lists for the fictional pipeline's names. Code builds every company and person from these with the seed, so
// no model invents a name and no record is copied from anywhere. The parts are plain nature and place words, picked
// to read as made up together. No sector here is a news publisher, a financial news business or a market-data
// business (Conference room spec 6.2), and no title is SVP or EVP.

export const NAME_PARTS = [
  "Alder", "Amberly", "Ashgrove", "Bayberry", "Birchwell", "Bluestem", "Bramblewood", "Brightwater", "Cedarline",
  "Clearbrook", "Cloverfield", "Copperleaf", "Crestmoor", "Driftwood", "Elmstead", "Fernhollow", "Fieldstone",
  "Foxglove", "Glenhaven", "Goldfinch", "Hartwell", "Hazelmere", "Heronwood", "Hollyhock", "Juniper", "Kestrel",
  "Lakemont", "Larkspur", "Linden", "Maplecrest", "Marigold", "Meadowlark", "Millbrook", "Moonvale", "Northfield",
  "Oakhurst", "Orchardview", "Pebblecreek", "Pinehollow", "Quillbrook", "Ravensdale", "Redfern", "Riverbend",
  "Rosemoor", "Saddlebrook", "Sageview", "Silverbirch", "Stonecrest", "Sunfield", "Sweetbay", "Tamarack",
  "Thistledown", "Timberly", "Wrenfield", "Willowmere", "Wintergreen", "Yarrowby",
];

// Employers across sectors, as a suffix and the HubSpot industry value it implies.
export const EMPLOYERS = [
  { suffix: "Logistics", industry: "LOGISTICS_AND_SUPPLY_CHAIN" },
  { suffix: "Freight", industry: "TRANSPORTATION_TRUCKING_RAILROAD" },
  { suffix: "Manufacturing", industry: "MACHINERY" },
  { suffix: "Foods", industry: "FOOD_PRODUCTION" },
  { suffix: "Hospitality Group", industry: "HOSPITALITY" },
  { suffix: "Outfitters", industry: "RETAIL" },
  { suffix: "Software", industry: "COMPUTER_SOFTWARE" },
  { suffix: "Engineering", industry: "CIVIL_ENGINEERING" },
  { suffix: "Builders", industry: "CONSTRUCTION" },
  { suffix: "University", industry: "HIGHER_EDUCATION" },
  { suffix: "School District", industry: "PRIMARY_SECONDARY_EDUCATION" },
  { suffix: "Health System", industry: "HOSPITAL_HEALTH_CARE" },
  { suffix: "Labs", industry: "BIOTECHNOLOGY" },
  { suffix: "Energy Cooperative", industry: "UTILITIES" },
  { suffix: "Design Studio", industry: "DESIGN" },
];

// Independent living communities.
export const RESIDENCES = ["Commons", "Place", "Village", "Gardens", "Terrace", "Residences"];

// Fictional towns for company addresses.
export const TOWNS = ["Harbor Point", "East Linden", "North Fairhaven", "Westbrook Falls", "Maple Junction", "Cedar Bluff", "Glen Ridge", "Stonebridge", "Lakeport", "Riverton Mills"];

export const FIRST = [
  "Avery", "Blake", "Camila", "Dana", "Eli", "Farah", "Gabe", "Hana", "Isaac", "Jada", "Kai", "Lena", "Marco", "Nia",
  "Omar", "Paige", "Quinn", "Rosa", "Sam", "Tessa", "Umar", "Vera", "Wes", "Ximena", "Yusuf", "Zoe", "Arjun",
  "Bea", "Cole", "Dev", "Esme", "Finn", "Grace", "Hugo", "Ines", "Jonah", "Kira", "Luis", "Mei", "Noel",
];

export const LAST = [
  "Abara", "Bellamy", "Castell", "Delacroix", "Ekwueme", "Fairlie", "Galloway", "Haldane", "Ishikawa", "Jessup",
  "Kowalczyk", "Lindqvist", "Marchetti", "Nakashima", "Okafor", "Pellegrino", "Quintero", "Rasmussen", "Sorensen",
  "Thorne", "Underhill", "Valdivia", "Whitlock", "Xiong", "Yarrow", "Zelenko", "Achterberg", "Brennagh", "Cardenas",
  "Dunmore",
];

export const TITLES = {
  work: ["Benefits lead", "Head of people", "Total rewards manager", "Employee experience lead", "Chief people officer", "HR operations manager"],
  residences: ["Executive director", "Resident services director", "Community life manager", "Operations director", "Wellness coordinator"],
};

// Short notes by stage, filled with the deal's own facts. Notes are the only free text in the seed, and they are
// templates, so no model writes them.
export const NOTES: Record<string, string[]> = {
  sourced: ["First conversation. Interested in caregiver support for {who}.", "Asked for a one-page overview for {who}."],
  qualified: ["Confirmed budget owner and a start window this year.", "Fits the {segment} profile. Next is a discovery call."],
  discovery: ["Discovery call covered rollout size and how {who} would sign up.", "Wants to see the household plan and the privacy terms."],
  pilot: ["Pilot running with a small group. Early sign-ups are steady.", "Pilot check-in, asked about reporting that stays in aggregate."],
  proposal: ["Proposal sent with the standard terms.", "Reviewing the proposal with their finance team."],
  closedwon: ["Signed. Kickoff scheduled with the launch team."],
  closedlost: ["Chose to wait until next year.", "No budget this cycle."],
};
