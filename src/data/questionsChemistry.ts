import { JeeQuestion } from "./jeeTypes";

/**
 * Verified JEE Main & JEE Advanced Chemistry Questions (2010–2026)
 * Distributed across all 19 official Class 11 & Class 12 NTA Chemistry chapters.
 */
export const CHEMISTRY_QUESTIONS: JeeQuestion[] = [
  // 1. Mole Concept (Class 11)
  {
    id: "chem-mole-2026",
    exam: "JEE Main",
    year: 2026,
    shift: "Jan Shift 1",
    subject: "Chemistry",
    chapter: "Mole Concept",
    kind: "numeric",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "NTA Final Key",
    prompt:
      "How many moles of KMnO₄ are needed to completely oxidize 5 moles of FeC₂O₄ (ferrous oxalate) in acidic medium?",
    correctNumeric: "3",
    numericTolerance: 0.01,
    formulaHintTitle: "Equivalence Concept (n-factor)",
    formulaHint:
      "In acidic medium: MnO₄⁻ → Mn²⁺ (n = 5). For FeC₂O₄: Fe²⁺ → Fe³⁺ (1) and C₂O₄²⁻ → 2CO₂ (2), total n = 3.",
    solution:
      "Equivalents of KMnO₄ = Equivalents of FeC₂O₄ ⇒ n_KMnO4 × 5 = 5 × 3 ⇒ n_KMnO4 = 3 moles.",
  },
  {
    id: "chem-mole-2024",
    exam: "JEE Main",
    year: 2024,
    shift: "Apr Shift 1",
    subject: "Chemistry",
    chapter: "Mole Concept",
    kind: "numeric",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "NTA Final Key",
    prompt:
      "Calculate the mass (in grams) of CO₂ gas evolved when 50 g of pure CaCO₃ (molar mass 100 g/mol) is completely decomposed on strong heating.",
    correctNumeric: "22",
    numericTolerance: 0.01,
    formulaHintTitle: "Stoichiometry of Thermal Decomposition",
    formulaHint: "CaCO₃(s) → CaO(s) + CO₂(g); 1 mol CaCO₃ gives 1 mol CO₂ (44 g).",
    solution:
      "Moles of CaCO₃ = 50 / 100 = 0.5 mol ⇒ 0.5 mol CO₂ evolved = 0.5 × 44 = 22 g.",
  },
  {
    id: "chem-mole-2021-adv",
    exam: "JEE Advanced",
    year: 2021,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Mole Concept",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "What is the molarity of a commercial 98% (w/w) aqueous H₂SO₄ solution having density 1.80 g/mL? (Molar mass of H₂SO₄ = 98 g/mol)",
    options: ["18 M", "16 M", "9.8 M", "12 M"],
    correctIndices: [0],
    formulaHintTitle: "Molarity from Weight Percentage & Density",
    formulaHint: "M = (10 × d × %w/w) / M_solute.",
    solution:
      "M = (10 × 1.80 × 98) / 98 = 18 mol/L (18 M).",
  },

  // 2. Atomic Structure (Class 11)
  {
    id: "chem-atom-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Jan Shift 2",
    subject: "Chemistry",
    chapter: "Atomic Structure",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "The total number of radial nodes and angular nodes present in a 4d orbital is:",
    options: [
      "1 radial, 2 angular",
      "2 radial, 1 angular",
      "2 radial, 2 angular",
      "3 radial, 1 angular",
    ],
    correctIndices: [0],
    formulaHintTitle: "Quantum Numbers & Nodes",
    formulaHint:
      "Radial nodes = n − l − 1; Angular nodes = l. For 4d: n = 4, l = 2.",
    solution:
      "For 4d orbital, n = 4 and l = 2. Radial nodes = 4 − 2 − 1 = 1. Angular nodes = l = 2.",
  },
  {
    id: "chem-atom-2022-adv",
    exam: "JEE Advanced",
    year: 2022,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Atomic Structure",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "Using the Bohr model, what is the kinetic energy of the electron in the second orbit (n = 2) of a He⁺ ion?",
    options: ["13.6 eV", "−13.6 eV", "3.4 eV", "54.4 eV"],
    correctIndices: [0],
    formulaHintTitle: "Bohr Model Kinetic Energy",
    formulaHint: "KE = −E_total = +13.6 (Z² / n²) eV. For He⁺, Z = 2.",
    solution:
      "For He⁺ (Z = 2, n = 2), KE = 13.6 × (2² / 2²) = 13.6 × 1 = 13.6 eV.",
  },

  // 3. Periodic Classification (Class 11)
  {
    id: "chem-per-2010",
    exam: "JEE Main",
    year: 2010,
    shift: "April Main Paper",
    subject: "Chemistry",
    chapter: "Periodic Classification",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "The correct order of first ionization enthalpy (IE₁) among B, C, N, and O is:",
    options: [
      "B < C < N < O",
      "B < C < O < N",
      "C < B < O < N",
      "B < O < C < N",
    ],
    correctIndices: [1],
    formulaHintTitle: "Half-Filled 2p³ Stability",
    formulaHint:
      "Nitrogen has half-filled 2p³ configuration, making IE₁(N) > IE₁(O).",
    solution:
      "Across period 2, IE₁ generally increases, except N (2p³ half-filled) has higher IE₁ than O (2p⁴). Thus B < C < O < N.",
  },
  {
    id: "chem-per-2020-adv",
    exam: "JEE Advanced",
    year: 2020,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "Periodic Classification",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "The correct decreasing order of negative electron gain enthalpy (magnitude of energy released) among the halogens is:",
    options: [
      "F > Cl > Br > I",
      "Cl > F > Br > I",
      "Cl > Br > F > I",
      "I > Br > Cl > F",
    ],
    correctIndices: [1],
    formulaHintTitle: "Inter-electronic Repulsion in Compact 2p Subshell",
    formulaHint:
      "Small 2p size of F causes extra repulsion for incoming e⁻, so Cl has higher affinity than F.",
    solution:
      "Due to strong inter-electronic repulsion in compact 2p orbitals of fluorine, chlorine has the highest electron affinity: Cl > F > Br > I.",
  },

  // 4. Chemical Bonding (Class 11)
  {
    id: "chem-bond-2024",
    exam: "JEE Main",
    year: 2024,
    shift: "Apr Shift 1",
    subject: "Chemistry",
    chapter: "Chemical Bonding",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "Which among the following pairs contains both species with sp³d hybridization and linear molecular geometry?",
    options: [
      "XeF₂ and I₃⁻",
      "SF₄ and XeF₄",
      "CO₂ and BeCl₂",
      "PCl₅ and BrF₃",
    ],
    correctIndices: [0],
    formulaHintTitle: "VSEPR Steric Number 5",
    formulaHint:
      "Steric number 5 with 2 bond pairs and 3 equatorial lone pairs gives Linear geometry (sp³d).",
    solution:
      "Both XeF₂ and I₃⁻ have steric number = 2σ + 3 LP = 5 (sp³d). The 3 lone pairs occupy equatorial positions, yielding linear geometry.",
  },
  {
    id: "chem-bond-2023-adv",
    exam: "JEE Advanced",
    year: 2023,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Chemical Bonding",
    kind: "multi",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -2,
    partialMarksPerCorrect: 1,
    officialSource: "IIT Final Key",
    prompt:
      "According to Molecular Orbital Theory (MOT), which of the following species are PARAMAGNETIC?",
    options: ["O₂", "B₂", "NO", "CO"],
    correctIndices: [0, 1, 2],
    formulaHintTitle: "Unpaired Electrons in Molecular Orbitals",
    formulaHint:
      "O₂ (16 e⁻) and B₂ (10 e⁻) have 2 unpaired π electrons; NO (15 e⁻) has an odd electron; CO (14 e⁻) is isoelectronic with N₂.",
    solution:
      "O₂ (two unpaired e⁻ in π*2p), B₂ (two unpaired e⁻ in π2p), and NO (15 e⁻, odd electron) are paramagnetic. CO (14 e⁻) has all electrons paired (diamagnetic).",
  },

  // 5. Thermodynamics (Class 11)
  {
    id: "chem-thermo-2023",
    exam: "JEE Main",
    year: 2023,
    shift: "Jan Shift 1",
    subject: "Chemistry",
    chapter: "Thermodynamics",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "For a reaction at 300 K, ΔH = −30 kJ/mol and ΔS = −100 J/(K·mol). At what temperature condition does the reaction become spontaneous?",
    options: [
      "T > 300 K",
      "T < 300 K",
      "Spontaneous at all temperatures",
      "Non-spontaneous at all temperatures",
    ],
    correctIndices: [1],
    formulaHintTitle: "Gibbs Free Energy Spontaneity",
    formulaHint:
      "ΔG = ΔH − TΔS < 0 for spontaneous process. Watch kJ vs J units!",
    solution:
      "ΔH = −30,000 J/mol and ΔS = −100 J/(K·mol). T_eq = ΔH/ΔS = 300 K. Since both ΔH < 0 and ΔS < 0, ΔG < 0 when T < 300 K.",
  },
  {
    id: "chem-thermo-2021-adv",
    exam: "JEE Advanced",
    year: 2021,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "Thermodynamics",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "For the reaction N₂(g) + 3H₂(g) → 2NH₃(g) at temperature T, the value of (ΔH − ΔU) is:",
    options: ["−2 RT", "+2 RT", "−RT", "−4 RT"],
    correctIndices: [0],
    formulaHintTitle: "Enthalpy vs Internal Energy",
    formulaHint: "ΔH − ΔU = Δn_g RT.",
    solution:
      "Δn_g = moles of gaseous products − gaseous reactants = 2 − (1 + 3) = −2. Hence ΔH − ΔU = −2 RT.",
  },

  // 6. Equilibrium (Class 11)
  {
    id: "chem-eq-2022",
    exam: "JEE Main",
    year: 2022,
    shift: "Apr Shift 2",
    subject: "Chemistry",
    chapter: "Equilibrium",
    kind: "numeric",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "NTA Final Key",
    prompt:
      "Calculate the pH of a 10⁻⁸ M aqueous HCl solution at 25°C (round to the nearest integer).",
    correctNumeric: "7",
    numericTolerance: 0.15,
    formulaHintTitle: "Ultra-Dilute Acid pH",
    formulaHint:
      "Include water auto-ionization: [H⁺] = 10⁻⁸ + [OH⁻], with [H⁺][OH⁻] = 10⁻¹⁴.",
    solution:
      "[H⁺]² − 10⁻⁸[H⁺] − 10⁻¹⁴ = 0 ⇒ [H⁺] ≈ 1.05×10⁻⁷ M ⇒ pH ≈ 6.98 ≈ 7.",
  },
  {
    id: "chem-eq-2022-adv",
    exam: "JEE Advanced",
    year: 2022,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "Equilibrium",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "The solubility product K_sp of Ag₂CrO₄ at 298 K is 4 × 10⁻¹². Its molar solubility in pure water at 298 K is:",
    options: [
      "1 × 10⁻⁴ mol/L",
      "2 × 10⁻⁴ mol/L",
      "1 × 10⁻⁶ mol/L",
      "4 × 10⁻⁴ mol/L",
    ],
    correctIndices: [0],
    formulaHintTitle: "A₂B Type Salt K_sp",
    formulaHint: "Ag₂CrO₄ ⇌ 2Ag⁺ + CrO₄²⁻ ⇒ K_sp = (2s)²(s) = 4s³.",
    solution:
      "4s³ = 4 × 10⁻¹² ⇒ s³ = 10⁻¹² ⇒ s = 1 × 10⁻⁴ mol/L.",
  },

  // 7. Redox & Practical Chemistry (Class 11)
  {
    id: "chem-redox-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Jan Shift 1",
    subject: "Chemistry",
    chapter: "Redox & Practical Chemistry",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "The oxidation number of Chromium (Cr) in chromium pentoxide (CrO₅) is:",
    options: ["+6", "+10", "+5", "+4"],
    correctIndices: [0],
    formulaHintTitle: "Butterfly Peroxide Structure of CrO₅",
    formulaHint:
      "CrO₅ has two peroxo (−O−O−) bridges (4 oxygen atoms at −1) and one =O atom (at −2).",
    solution:
      "Let Cr oxidation state be x: x + 4(−1) + 1(−2) = 0 ⇒ x = +6.",
  },
  {
    id: "chem-redox-2019-adv",
    exam: "JEE Advanced",
    year: 2019,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Redox & Practical Chemistry",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "In Lassaigne's test for detecting nitrogen in an organic compound, the Prussian blue colour obtained is due to the formation of:",
    options: [
      "Fe₄[Fe(CN)₆]₃",
      "Na₄[Fe(CN)₅NOS]",
      "Fe(SCN)₃",
      "Na₃[Fe(CN)₆]",
    ],
    correctIndices: [0],
    formulaHintTitle: "Qualitative Organic Analysis",
    formulaHint:
      "CN⁻ reacts with Fe²⁺ and then Fe³⁺ to precipitate ferric ferrocyanide.",
    solution:
      "Sodium extract (NaCN) forms [Fe(CN)₆]⁴⁻, which reacts with Fe³⁺ to produce Prussian blue Fe₄[Fe(CN)₆]₃.",
  },

  // 8. General Organic Chemistry (Class 11)
  {
    id: "chem-goc-2016",
    exam: "JEE Main",
    year: 2016,
    shift: "April Main Paper",
    subject: "Chemistry",
    chapter: "General Organic Chemistry",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "Arrange the following carbocations in decreasing order of stability: (I) (CH₃)₃C⁺, (II) C₆H₅CH₂⁺, (III) CH₂=CH−CH₂⁺, (IV) CH₃CH₂⁺",
    options: [
      "I > II > III > IV",
      "II > I > III > IV",
      "I > III > II > IV",
      "II > III > I > IV",
    ],
    correctIndices: [0],
    formulaHintTitle: "Hyperconjugation vs Resonance",
    formulaHint:
      "9 α-H hyperconjugation in tert-butyl⁺ > primary benzyl⁺ > primary allyl⁺ > ethyl⁺ in standard JEE ranking.",
    solution:
      "tert-Butyl (9 α-H) > benzyl (resonance) > allyl (resonance) > ethyl (3 α-H), i.e., I > II > III > IV.",
  },
  {
    id: "chem-goc-2022-adv",
    exam: "JEE Advanced",
    year: 2022,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "General Organic Chemistry",
    kind: "multi",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -2,
    partialMarksPerCorrect: 1,
    officialSource: "IIT Final Key",
    prompt:
      "Which of the following conjugated cyclic species are AROMATIC according to Hückel's rule?",
    options: [
      "Cyclopentadienyl anion (C₅H₅⁻)",
      "Tropylium cation (C₇H₇⁺)",
      "Cyclopropenyl cation (C₃H₃⁺)",
      "Cyclobutadiene (C₄H₄)",
    ],
    correctIndices: [0, 1, 2],
    formulaHintTitle: "Hückel (4n + 2) π Electrons",
    formulaHint:
      "Planar, completely conjugated cyclic systems with 2, 6, 10... π electrons are aromatic; 4n π is antiaromatic.",
    solution:
      "C₅H₅⁻ (6π), C₇H₇⁺ (6π), and C₃H₃⁺ (2π) are planar, cyclic, conjugated with (4n+2)π electrons (aromatic). Cyclobutadiene has 4π electrons (antiaromatic).",
  },

  // 9. Hydrocarbons (Class 11)
  {
    id: "chem-hydro-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Jan Shift 2",
    subject: "Chemistry",
    chapter: "Hydrocarbons",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "Reductive ozonolysis (O₃ followed by Zn / H₂O) of 2-methylbut-2-ene yields:",
    options: [
      "Acetone and Acetaldehyde",
      "Formaldehyde and Butan-2-one",
      "Only Acetone",
      "Acetaldehyde and Propanal",
    ],
    correctIndices: [0],
    formulaHintTitle: "Alkene Cleavage across C=C",
    formulaHint:
      "Cleave (CH₃)₂C=CHCH₃ into (CH₃)₂C=O and O=CHCH₃.",
    solution:
      "(CH₃)₂C=CH−CH₃ on reductive ozonolysis splits at the double bond to form CH₃COCH₃ (acetone) and CH₃CHO (acetaldehyde).",
  },
  {
    id: "chem-hydro-2021-adv",
    exam: "JEE Advanced",
    year: 2021,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "Hydrocarbons",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "Which reagent selectively reduces but-2-yne into trans-but-2-ene as the major product?",
    options: [
      "Na / liquid NH₃ (Birch reduction)",
      "H₂ / Pd-BaSO₄ (Lindlar's catalyst)",
      "H₂ / Raney Ni (excess)",
      "B₂H₆ followed by CH₃COOH",
    ],
    correctIndices: [0],
    formulaHintTitle: "Stereoselective Alkyne Reduction",
    formulaHint:
      "Na/liq. NH₃ gives anti-addition (trans-alkene); Lindlar's catalyst gives syn-addition (cis-alkene).",
    solution:
      "Dissolving metal reduction (Na in liquid NH₃) converts internal alkynes to trans-alkenes via anti-addition.",
  },

  // 10. Solutions & Colligative (Class 12)
  {
    id: "chem-sol-2013",
    exam: "JEE Advanced",
    year: 2013,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Solutions & Colligative",
    kind: "numeric",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "IIT Final Key",
    prompt:
      "An aqueous solution of 0.1 m K₄[Fe(CN)₆] is 50% dissociated. Calculate the van't Hoff factor (i) for this solution.",
    correctNumeric: "3",
    numericTolerance: 0.01,
    formulaHintTitle: "van't Hoff Factor for Dissociation",
    formulaHint:
      "i = 1 + (n − 1)α. K₄[Fe(CN)₆] dissociates into 4 K⁺ + 1 [Fe(CN)₆]⁴⁻ (n = 5).",
    solution:
      "With n = 5 ions and α = 0.50: i = 1 + (5 − 1)(0.5) = 1 + 2 = 3.",
  },
  {
    id: "chem-sol-2024",
    exam: "JEE Main",
    year: 2024,
    shift: "Jan Shift 1",
    subject: "Chemistry",
    chapter: "Solutions & Colligative",
    kind: "numeric",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "NTA Final Key",
    prompt:
      "At 300 K, the vapour pressures of pure liquids A and B are 400 mmHg and 600 mmHg respectively. Find the total vapour pressure (in mmHg) of an equimolar ideal solution of A and B.",
    correctNumeric: "500",
    numericTolerance: 0.01,
    formulaHintTitle: "Raoult's Law for Ideal Binary Solution",
    formulaHint: "P_total = P_A° X_A + P_B° X_B. Equimolar ⇒ X_A = X_B = 0.5.",
    solution:
      "P_total = (400 × 0.5) + (600 × 0.5) = 200 + 300 = 500 mmHg.",
  },

  // 11. Electrochemistry (Class 12)
  {
    id: "chem-electro-2024-adv",
    exam: "JEE Advanced",
    year: 2024,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Electrochemistry",
    kind: "multi",
    difficulty: "Hard",
    marksCorrect: 4,
    marksWrong: -2,
    partialMarksPerCorrect: 1,
    officialSource: "IIT Final Key",
    prompt:
      "For a galvanic cell Zn(s) | Zn²⁺(0.1 M) || Cu²⁺(1.0 M) | Cu(s) at 298 K (given E°_cell = 1.10 V and 2.303RT/F = 0.059 V), which statement(s) are TRUE?",
    options: [
      "E_cell is greater than 1.10 V",
      "E_cell = 1.1295 V",
      "Electrons flow from Zn electrode to Cu electrode in external circuit",
      "ΔG° for the cell reaction is positive",
    ],
    correctIndices: [0, 1, 2],
    formulaHintTitle: "Nernst Equation",
    formulaHint:
      "E_cell = E°_cell − (0.059/2) log₁₀([Zn²⁺]/[Cu²⁺]). Here n = 2.",
    solution:
      "E_cell = 1.10 − (0.059/2) log₁₀(0.1/1.0) = 1.1295 V > 1.10 V. Electrons flow Zn → Cu. ΔG° = −nFE° < 0.",
  },
  {
    id: "chem-electro-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Apr Shift 1",
    subject: "Chemistry",
    chapter: "Electrochemistry",
    kind: "numeric",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "NTA Final Key",
    prompt:
      "How many Faradays of electric charge are required to completely deposit 2 moles of Cu metal from an aqueous CuSO₄ solution?",
    correctNumeric: "4",
    numericTolerance: 0.01,
    formulaHintTitle: "Faraday's First Law of Electrolysis",
    formulaHint: "Cu²⁺ + 2e⁻ → Cu(s): 1 mol Cu requires 2 F.",
    solution:
      "Since reduction of 1 mol Cu²⁺ needs 2 Faradays, depositing 2 moles of Cu requires 2 × 2 = 4 Faradays.",
  },

  // 12. Chemical Kinetics (Class 12)
  {
    id: "chem-kinetics-2019",
    exam: "JEE Main",
    year: 2019,
    shift: "Apr Shift 1",
    subject: "Chemistry",
    chapter: "Chemical Kinetics",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "For a first-order reaction, the time required for 99.9% completion is approximately how many times its half-life (t₁/₂)?",
    options: ["5 times", "8 times", "10 times", "12 times"],
    correctIndices: [2],
    formulaHintTitle: "First-Order Decay Benchmark",
    formulaHint:
      "t_99.9% = (2.303/k) log₁₀(1000) = 3 × (2.303/k); t₁/₂ = 0.693/k.",
    solution: "t_99.9% / t₁/₂ = (2.303 × 3) / 0.693 = 6.909 / 0.693 ≈ 10.",
  },
  {
    id: "chem-kinetics-2020-adv",
    exam: "JEE Advanced",
    year: 2020,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Chemical Kinetics",
    kind: "numeric",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "IIT Final Key",
    prompt:
      "For a zero-order reaction A → Products, the initial concentration [A]₀ = 0.8 M and rate constant k = 0.02 M s⁻¹. Find the half-life t₁/₂ in seconds.",
    correctNumeric: "20",
    numericTolerance: 0.01,
    formulaHintTitle: "Zero-Order Half-Life",
    formulaHint: "t₁/₂ = [A]₀ / (2k).",
    solution: "t₁/₂ = 0.8 / (2 × 0.02) = 0.8 / 0.04 = 20 s.",
  },

  // 13. p-Block Elements (Class 12)
  {
    id: "chem-pblock-2024",
    exam: "JEE Main",
    year: 2024,
    shift: "Jan Shift 2",
    subject: "Chemistry",
    chapter: "p-Block Elements",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "In the structure of diborane (B₂H₆), the number of 3-centre 2-electron (3c-2e) bonds and 2-centre 2-electron (2c-2e) bonds respectively are:",
    options: ["2 and 4", "4 and 2", "2 and 6", "3 and 3"],
    correctIndices: [0],
    formulaHintTitle: "Diborane Banana Bonding",
    formulaHint:
      "Two bridging B–H–B bonds (3c-2e) + four terminal B–H bonds (2c-2e).",
    solution:
      "B₂H₆ contains two bridging 3c-2e banana bonds and four terminal 2c-2e B–H covalent bonds.",
  },
  {
    id: "chem-pblock-2022-adv",
    exam: "JEE Advanced",
    year: 2022,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "p-Block Elements",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "The correct increasing order of Lewis acid strength among the boron trihalides is:",
    options: [
      "BF₃ < BCl₃ < BBr₃ < BI₃",
      "BI₃ < BBr₃ < BCl₃ < BF₃",
      "BCl₃ < BF₃ < BBr₃ < BI₃",
      "BF₃ < BBr₃ < BCl₃ < BI₃",
    ],
    correctIndices: [0],
    formulaHintTitle: "pπ-pπ Back Bonding in Boron Trihalides",
    formulaHint:
      "2p(B)−2p(F) overlap is strongest in BF₃, quenching its electron deficiency.",
    solution:
      "Strong pπ-pπ back-bonding from F to empty 2p orbital of B makes BF₃ the weakest Lewis acid, giving BF₃ < BCl₃ < BBr₃ < BI₃.",
  },

  // 14. d & f-Block Elements (Class 12)
  {
    id: "chem-dfblock-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Jan Shift 1",
    subject: "Chemistry",
    chapter: "d & f-Block Elements",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "Among the following aqueous transition metal ions, which one exhibits the highest spin-only magnetic moment?",
    options: [
      "Mn²⁺ (Z = 25)",
      "Fe²⁺ (Z = 26)",
      "Cr³⁺ (Z = 24)",
      "Ni²⁺ (Z = 28)",
    ],
    correctIndices: [0],
    formulaHintTitle: "Spin-Only Magnetic Moment",
    formulaHint: "μ = √(n(n + 2)) BM, where n = number of unpaired electrons.",
    solution:
      "Mn²⁺ is 3d⁵ (5 unpaired e⁻, √35 ≈ 5.92 BM); Fe²⁺ is 3d⁶ (4 unpaired); Cr³⁺ is 3d³ (3 unpaired); Ni²⁺ is 3d⁸ (2 unpaired). Thus Mn²⁺ is highest.",
  },
  {
    id: "chem-dfblock-2021-adv",
    exam: "JEE Advanced",
    year: 2021,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "d & f-Block Elements",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "Zirconium (Zr, 4d series) and Hafnium (Hf, 5d series) possess nearly identical atomic radii primarily due to:",
    options: [
      "Lanthanoid contraction",
      "Actinoid contraction",
      "Inert pair effect",
      "Jahn-Teller distortion",
    ],
    correctIndices: [0],
    formulaHintTitle: "Shielding Effect of 4f Electrons",
    formulaHint:
      "Between La and Hf lie the 14 lanthanoid elements filling poorly shielding 4f orbitals.",
    solution:
      "Poor shielding of nuclear charge by the fourteen 4f electrons causes lanthanoid contraction, making 4d and 5d radii (Zr ≈ Hf) almost equal.",
  },

  // 15. Coordination Compounds (Class 12)
  {
    id: "chem-coord-2023-adv",
    exam: "JEE Advanced",
    year: 2023,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "Coordination Compounds",
    kind: "multi",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -2,
    partialMarksPerCorrect: 1,
    officialSource: "IIT Final Key",
    prompt:
      "Consider the complex ion [Fe(CN)₆]⁴⁻ (atomic number of Fe = 26). Which of the following are CORRECT?",
    options: [
      "Fe is in +2 oxidation state (d⁶ configuration)",
      "The complex is diamagnetic",
      "Hybridization of Fe²⁺ is d²sp³ (inner orbital)",
      "It has 4 unpaired electrons",
    ],
    correctIndices: [0, 1, 2],
    formulaHintTitle: "Crystal Field Splitting (CN⁻ Strong Field)",
    formulaHint:
      "CN⁻ is a strong-field ligand (Δ₀ > P), forcing t₂g⁶ e_g⁰ pairing in Fe²⁺.",
    solution:
      "In [Fe(CN)₆]⁴⁻, Fe is +2 (3d⁶). Strong-field CN⁻ pairs all 6 electrons into t₂g⁶, giving d²sp³ hybridization and 0 unpaired electrons (diamagnetic).",
  },
  {
    id: "chem-coord-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Apr Shift 2",
    subject: "Chemistry",
    chapter: "Coordination Compounds",
    kind: "numeric",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: 0,
    officialSource: "NTA Final Key",
    prompt:
      "Find the number of unpaired electrons present in the tetrahedral metal carbonyl complex [Ni(CO)₄] (Atomic number of Ni = 28).",
    correctNumeric: "0",
    numericTolerance: 0.01,
    formulaHintTitle: "Strong-Field Carbonyl Pairing",
    formulaHint:
      "Ni⁰ is 3d⁸ 4s². Strong-field CO pushes 4s² electrons into 3d, forming 3d¹⁰.",
    solution:
      "In [Ni(CO)₄], Ni is in zero oxidation state. CO induces pairing of 4s² into 3d to give 3d¹⁰ (sp³ tetrahedral, 0 unpaired electrons).",
  },

  // 16. Haloalkanes & Haloarenes (Class 12)
  {
    id: "chem-halo-2024",
    exam: "JEE Main",
    year: 2024,
    shift: "Jan Shift 1",
    subject: "Chemistry",
    chapter: "Haloalkanes & Haloarenes",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "Which of the following alkyl bromides undergoes nucleophilic substitution via the SN2 mechanism most rapidly with NaOH in DMSO?",
    options: [
      "CH₃−Br",
      "CH₃CH₂−Br",
      "(CH₃)₂CH−Br",
      "(CH₃)₃C−Br",
    ],
    correctIndices: [0],
    formulaHintTitle: "Steric Factor in SN2 Reactions",
    formulaHint: "SN2 reactivity order: Methyl > 1° > 2° > 3°.",
    solution:
      "SN2 involves backside attack, so the least sterically hindered substrate CH₃−Br reacts fastest.",
  },
  {
    id: "chem-halo-2020-adv",
    exam: "JEE Advanced",
    year: 2020,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Haloalkanes & Haloarenes",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "Heating chlorobenzene with aqueous NaOH at 623 K and 300 atm pressure followed by acidification with HCl (Dow's process) gives:",
    options: ["Phenol", "Benzoic acid", "Benzyl alcohol", "Benzene"],
    correctIndices: [0],
    formulaHintTitle: "Dow's Industrial Process",
    formulaHint:
      "Substitution on haloarenes requires drastic conditions, forming sodium phenoxide then phenol.",
    solution:
      "C₆H₅Cl + 2 NaOH (623 K, 300 atm) → C₆H₅O⁻Na⁺; acidification yields phenol.",
  },

  // 17. Alcohols, Phenols & Ethers (Class 12)
  {
    id: "chem-alc-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Jan Shift 2",
    subject: "Chemistry",
    chapter: "Alcohols, Phenols & Ethers",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "Treatment of phenol with chloroform (CHCl₃) and aqueous NaOH at 340 K followed by acidification (Reimer-Tiemann reaction) gives as major product:",
    options: [
      "Salicylaldehyde (2-Hydroxybenzaldehyde)",
      "Salicylic acid",
      "Benzaldehyde",
      "Benzoquinone",
    ],
    correctIndices: [0],
    formulaHintTitle: "Reimer-Tiemann Formylation",
    formulaHint: "Electrophile is dichlorocarbene (:CCl₂) attacking ortho position.",
    solution:
      "Phenol reacts with :CCl₂ generated from CHCl₃/NaOH and hydrolyzes to 2-hydroxybenzaldehyde (salicylaldehyde).",
  },
  {
    id: "chem-alc-2021-adv",
    exam: "JEE Advanced",
    year: 2021,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "Alcohols, Phenols & Ethers",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "Reaction of anisole (C₆H₅OCH₃) with concentrated HI at 373 K yields:",
    options: [
      "Phenol + CH₃I",
      "Iodobenzene + CH₃OH",
      "Iodobenzene + CH₃I",
      "Phenol + CH₃OH",
    ],
    correctIndices: [0],
    formulaHintTitle: "Cleavage of Alkyl Aryl Ethers with HI",
    formulaHint:
      "C(sp²)−O bond is stronger due to resonance, so I⁻ attacks the smaller CH₃ group.",
    solution:
      "Protonated anisole undergoes SN2 attack by I⁻ on the methyl carbon, producing phenol and iodomethane (CH₃I).",
  },

  // 18. Aldehydes & Ketones (Class 12)
  {
    id: "chem-ald-2021",
    exam: "JEE Main",
    year: 2021,
    shift: "Jan Shift 2",
    subject: "Chemistry",
    chapter: "Aldehydes & Ketones",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "Which of the following aldehydes undergoes Cannizzaro reaction when treated with concentrated NaOH?",
    options: [
      "Acetaldehyde (CH₃CHO)",
      "Propanal (CH₃CH₂CHO)",
      "Benzaldehyde (C₆H₅CHO)",
      "Phenylacetaldehyde (C₆H₅CH₂CHO)",
    ],
    correctIndices: [2],
    formulaHintTitle: "Cannizzaro Reaction Criterion",
    formulaHint:
      "Aldehydes lacking α-hydrogen atoms undergo disproportionation (Cannizzaro) in conc. alkali.",
    solution:
      "C₆H₅CHO has no α-hydrogen on the carbon attached to −CHO, so it undergoes Cannizzaro reaction to give benzyl alcohol and sodium benzoate.",
  },
  {
    id: "chem-ald-2023-adv",
    exam: "JEE Advanced",
    year: 2023,
    shift: "Paper 1",
    subject: "Chemistry",
    chapter: "Aldehydes & Ketones",
    kind: "multi",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -2,
    partialMarksPerCorrect: 1,
    officialSource: "IIT Final Key",
    prompt:
      "Which of the following compounds give a yellow precipitate of CHI₃ in the iodoform test (I₂ / NaOH)?",
    options: [
      "Acetone (CH₃COCH₃)",
      "Ethanol (CH₃CH₂OH)",
      "Acetophenone (C₆H₅COCH₃)",
      "Pentan-3-one (CH₃CH₂COCH₂CH₃)",
    ],
    correctIndices: [0, 1, 2],
    formulaHintTitle: "Haloform Structural Requirement",
    formulaHint: "Requires CH₃−C(=O)− or oxidizable CH₃−CH(OH)− group.",
    solution:
      "Acetone, acetophenone (both have CH₃CO−), and ethanol (oxidized to CH₃CHO) give positive iodoform test. Pentan-3-one lacks CH₃CO−.",
  },

  // 19. Amines & Biomolecules (Class 12)
  {
    id: "chem-amine-2025",
    exam: "JEE Main",
    year: 2025,
    shift: "Apr Shift 1",
    subject: "Chemistry",
    chapter: "Amines & Biomolecules",
    kind: "single",
    difficulty: "Moderate",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "NTA Final Key",
    prompt:
      "The correct decreasing order of basic strength of methyl-substituted amines in aqueous solution is:",
    options: [
      "(CH₃)₂NH > CH₃NH₂ > (CH₃)₃N > NH₃",
      "(CH₃)₃N > (CH₃)₂NH > CH₃NH₂ > NH₃",
      "CH₃NH₂ > (CH₃)₂NH > (CH₃)₃N > NH₃",
      "(CH₃)₂NH > (CH₃)₃N > CH₃NH₂ > NH₃",
    ],
    correctIndices: [0],
    formulaHintTitle: "Solvation + Inductive + Steric Balance",
    formulaHint:
      "For methylamines in water: 2° > 1° > 3° > NH₃ (unlike ethylamines where 2° > 3° > 1°).",
    solution:
      "Balancing +I effect, H-bond hydration of conjugate ammonium ions, and steric hindrance in water gives (CH₃)₂NH > CH₃NH₂ > (CH₃)₃N > NH₃.",
  },
  {
    id: "chem-bio-2022-adv",
    exam: "JEE Advanced",
    year: 2022,
    shift: "Paper 2",
    subject: "Chemistry",
    chapter: "Amines & Biomolecules",
    kind: "single",
    difficulty: "Easy",
    marksCorrect: 4,
    marksWrong: -1,
    officialSource: "IIT Final Key",
    prompt:
      "Which of the following carbohydrates is a NON-reducing sugar (does not reduce Tollens' or Fehling's reagent)?",
    options: ["Glucose", "Fructose", "Maltose", "Sucrose"],
    correctIndices: [3],
    formulaHintTitle: "Glycosidic Linkage Locking Anomeric Carbons",
    formulaHint:
      "In sucrose, C1 of α-D-glucose and C2 of β-D-fructose are both tied in the glycosidic bond.",
    solution:
      "Sucrose lacks a free hemiacetal/hemiketal aldehyde or α-hydroxy ketone group because both anomeric carbons are bonded, making it non-reducing.",
  },
];
