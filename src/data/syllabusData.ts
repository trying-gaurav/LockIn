import { ExamType, SubjectName, SyllabusChapter } from "./jeeTypes";

export type ClassLevel = "Class 11" | "Class 12";

export interface NtaChapterMeta {
  subject: SubjectName;
  chapter: string;
  classLevel: ClassLevel;
  exams: ExamType[];
  weightage: string;
  keyFormulas: string[];
}

/**
 * Complete Official NTA JEE Main & IIT JEE Advanced Class 11 + Class 12 Chapter Catalog.
 */
export const NTA_CHAPTER_CATALOG: NtaChapterMeta[] = [
  // ==================== PHYSICS: CLASS 11 ====================
  {
    subject: "Physics",
    chapter: "Physics & Measurement",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 3–4%",
    keyFormulas: [
      "Percentage Error: ΔZ/Z = a(ΔA/A) + b(ΔB/B)",
      "Least Count (Vernier) = 1 MSD − 1 VSD",
      "Screw Gauge LC = Pitch / Circular Scale Divisions",
    ],
  },
  {
    subject: "Physics",
    chapter: "Kinematics",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Range R = u² sin(2θ) / g",
      "Trajectory: y = x tan θ − gx² / (2u² cos²θ)",
      "Relative Velocity: v_AB = v_A − v_B",
    ],
  },
  {
    subject: "Physics",
    chapter: "Laws of Motion",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "Limiting Friction: f_max = μ_s N",
      "Banking Angle (no friction): tan θ = v² / (Rg)",
      "Pseudo Force: F_p = −m a_frame",
    ],
  },
  {
    subject: "Physics",
    chapter: "Work, Energy & Power",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "Work-Energy Theorem: W_total = ΔK",
      "Power: P = F · v = dW / dt",
      "Elastic Collision 1D: v₂ − v₁ = u₁ − u₂",
    ],
  },
  {
    subject: "Physics",
    chapter: "Rotational Motion",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "τ = Iα = dL / dt",
      "Parallel Axis: I = I_cm + Md²",
      "Rolling Acceleration: a = g sin θ / (1 + k²/R²)",
    ],
  },
  {
    subject: "Physics",
    chapter: "Gravitation",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4%",
    keyFormulas: [
      "g(h) = g₀ [R / (R + h)]²",
      "Escape Speed: v_e = √(2GM / R)",
      "Orbital Speed: v_o = √(GM / r); T² ∝ r³",
    ],
  },
  {
    subject: "Physics",
    chapter: "Properties of Solids & Liquids",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Young's Modulus: Y = (F/A) / (ΔL/L)",
      "Bernoulli: P + ½ρv² + ρgh = constant",
      "Stokes Law: F = 6πηrv; Excess P (drop) = 2T/R",
    ],
  },
  {
    subject: "Physics",
    chapter: "Thermodynamics",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "First Law: ΔQ = ΔU + ΔW",
      "Adiabatic Work: W = nR(T₁ − T₂) / (γ − 1)",
      "Carnot Efficiency: η = 1 − T_sink / T_source",
    ],
  },
  {
    subject: "Physics",
    chapter: "Kinetic Theory of Gases",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Moderate · 3%",
    keyFormulas: [
      "v_rms = √(3RT / M)",
      "Internal Energy: U = (f / 2) nRT",
      "Mean Free Path: λ = 1 / (√2 π d² n)",
    ],
  },
  {
    subject: "Physics",
    chapter: "Oscillations & Waves",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5–6%",
    keyFormulas: [
      "SHM Speed: v = ω√(A² − x²)",
      "String Wave Speed: v = √(T / μ)",
      "Organ Pipe (closed): f_n = (2n − 1)v / (4L)",
    ],
  },

  // ==================== PHYSICS: CLASS 12 ====================
  {
    subject: "Physics",
    chapter: "Electrostatics",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 8%",
    keyFormulas: [
      "Gauss Law: ∮ E · dA = q_in / ε₀",
      "Capacitor Energy: U = ½CV² = Q² / (2C)",
      "Dipole Field (axial): E = 2kp / r³",
    ],
  },
  {
    subject: "Physics",
    chapter: "Current Electricity",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "Drift Velocity: I = n e A v_d",
      "Cell Terminal Voltage: V = E − Ir",
      "Balanced Wheatstone: R₁ / R₂ = R₃ / R₄",
    ],
  },
  {
    subject: "Physics",
    chapter: "Magnetism & EMI",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 8%",
    keyFormulas: [
      "Cyclotron Radius: r = mv / (qB)",
      "Faraday's Law: ε = −dΦ_B / dt",
      "LCR Resonance: ω₀ = 1 / √(LC)",
    ],
  },
  {
    subject: "Physics",
    chapter: "Electromagnetic Waves",
    classLevel: "Class 12",
    exams: ["JEE Main"],
    weightage: "Moderate · 2–3%",
    keyFormulas: [
      "Speed in Vacuum: c = 1 / √(μ₀ε₀) = E₀ / B₀",
      "Average Intensity: I = ½ ε₀ c E₀²",
      "Displacement Current: I_d = ε₀ dΦ_E / dt",
    ],
  },
  {
    subject: "Physics",
    chapter: "Optics",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 8%",
    keyFormulas: [
      "Lens Maker: 1/f = (μ − 1)(1/R₁ − 1/R₂)",
      "YDSE Fringe Width: β = λD / d",
      "Brewster Angle: tan θ_B = μ",
    ],
  },
  {
    subject: "Physics",
    chapter: "Dual Nature of Matter",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4%",
    keyFormulas: [
      "Photoelectric: K_max = hν − φ₀ = eV₀",
      "de Broglie: λ = h / √(2m·qV)",
      "Photon Momentum: p = h / λ = E / c",
    ],
  },
  {
    subject: "Physics",
    chapter: "Modern Physics",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "Bohr Radius: r_n = 0.529 (n² / Z) Å",
      "Hydrogen Energy: E_n = −13.6 (Z² / n²) eV",
      "Radioactive Decay: N = N₀ e^(−λt); t₁/₂ = ln 2 / λ",
    ],
  },
  {
    subject: "Physics",
    chapter: "Semiconductors & Electronics",
    classLevel: "Class 12",
    exams: ["JEE Main"],
    weightage: "High · 4%",
    keyFormulas: [
      "Mass-Action Law: n_e · n_h = n_i²",
      "Zener Regulation: I_Z = I_R − I_L",
      "De Morgan: (A + B)' = A' · B'",
    ],
  },

  // ==================== CHEMISTRY: CLASS 11 ====================
  {
    subject: "Chemistry",
    chapter: "Mole Concept",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Molarity M = n_solute / V_solution(L)",
      "Equivalence: N₁V₁ = N₂V₂",
      "Molarity from % w/w: M = (10 · d · %w) / M_solute",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Atomic Structure",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "Radial Nodes = n − l − 1; Angular = l",
      "Heisenberg: Δx · Δp ≥ h / (4π)",
      "Rydberg: 1/λ = R_H Z² (1/n₁² − 1/n₂²)",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Periodic Classification",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4%",
    keyFormulas: [
      "Half-filled 2p³ (N) > 2p⁴ (O) in IE₁",
      "Electron Affinity: Cl > F > Br > I",
      "Isoelectronic radius ∝ 1 / Z_eff",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Chemical Bonding",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "Steric Number = σ-bonds + Lone Pairs",
      "Bond Order = ½ (N_b − N_a)",
      "Fajan's Rule: Small cation + large anion → high covalency",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Thermodynamics",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 6%",
    keyFormulas: [
      "ΔG = ΔH − TΔS = −RT ln K",
      "ΔH = ΔU + Δn_g RT",
      "Kirchhoff: ΔH₂ − ΔH₁ = ΔC_p (T₂ − T₁)",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Equilibrium",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 6%",
    keyFormulas: [
      "K_p = K_c (RT)^(Δn_g)",
      "Buffer Henderson: pH = pK_a + log([Salt]/[Acid])",
      "Ostwald Dilution: α = √(K_a / C)",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Redox & Practical Chemistry",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Moderate · 3%",
    keyFormulas: [
      "KMnO₄ (acidic): n-factor = 5",
      "K₂Cr₂O₇ (acidic): n-factor = 6",
      "Iodometry: 2 S₂O₃²⁻ + I₂ → S₄O₆²⁻ + 2 I⁻",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "General Organic Chemistry",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "Hückel Aromaticity: Planar, conjugated, (4n + 2) π e⁻",
      "Carbocation Stability: Resonance > Hyperconjugation > +I",
      "pK_a lower ⇒ Stronger Acid",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Hydrocarbons",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Markovnikov Addition via more stable carbocation",
      "Ozonolysis: C=C → C=O + O=C",
      "Lindlar Catalyst: Alkyne → cis-Alkene",
    ],
  },

  // ==================== CHEMISTRY: CLASS 12 ====================
  {
    subject: "Chemistry",
    chapter: "Solutions & Colligative",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4%",
    keyFormulas: [
      "ΔT_b = i · K_b · m; π = i · C R T",
      "van't Hoff Dissociation: i = 1 + (n − 1)α",
      "Raoult's Law: P_total = P_A° X_A + P_B° X_B",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Electrochemistry",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Nernst (298 K): E = E° − (0.059 / n) log Q",
      "ΔG° = −n F E°_cell",
      "Kohlrausch: Λ°_m = ν_+ λ°_+ + ν_- λ°_-",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Chemical Kinetics",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "1st Order: k = (2.303 / t) log([A]₀ / [A])",
      "t₁/₂ (1st order) = 0.693 / k (independent of [A]₀)",
      "Arrhenius: ln(k₂/k₁) = (E_a / R)(1/T₁ − 1/T₂)",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "p-Block Elements",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "Inert Pair Effect: Lower oxidation state stable down group",
      "B₂H₆: Two 3c-2e banana bonds + four 2c-2e B–H bonds",
      "Back bonding order: BF₃ > BCl₃ > BBr₃",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "d & f-Block Elements",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "Spin-Only Magnetic Moment: μ = √(n(n + 2)) BM",
      "Lanthanoid Contraction: 4d ≈ 5d atomic radii",
      "Cr₂O₇²⁻ (orange) ⇌ 2 CrO₄²⁻ (yellow) with pH",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Coordination Compounds",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "Spectrochemical: I⁻ < Cl⁻ < H₂O < NH₃ < en < CN⁻ < CO",
      "Octahedral CFSE = (−0.4 t₂g + 0.6 e_g) Δ₀",
      "EAN = Z − OS + 2 × CN",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Haloalkanes & Haloarenes",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4%",
    keyFormulas: [
      "SN2 Rate: 1° > 2° > 3° (Walden Inversion)",
      "SN1 Rate: 3° > 2° > 1° (Racemization)",
      "Finkelstein: R–X + NaI (acetone) → R–I",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Alcohols, Phenols & Ethers",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4%",
    keyFormulas: [
      "Lucas Test Turbidity: 3° (immediate) > 2° (5 min) > 1°",
      "Reimer-Tiemann: Phenol + CHCl₃/NaOH → Salicylaldehyde",
      "Kolbe Reaction: Phenol + NaOH + CO₂ → Salicylic acid",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Aldehydes & Ketones",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 6%",
    keyFormulas: [
      "Aldol Condensation: Needs α-H",
      "Cannizzaro Reaction: No α-H (HCHO, C₆H₅CHO)",
      "Iodoform Positive: CH₃CO− or CH₃CH(OH)− group",
    ],
  },
  {
    subject: "Chemistry",
    chapter: "Amines & Biomolecules",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Aqueous Basicity (Me): 2° > 1° > 3° > NH₃",
      "Carbylamine Test: 1° Amine + CHCl₃ + KOH → R–NC",
      "Reducing Sugars: Positive Tollens / Fehling test",
    ],
  },

  // ==================== MATHEMATICS: CLASS 11 ====================
  {
    subject: "Mathematics",
    chapter: "Sets, Relations & Functions",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Equivalence Relation: Reflexive + Symmetric + Transitive",
      "Number of Functions (A → B) = |B|^|A|",
      "Bijective: Both Injective (1-1) & Surjective (onto)",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Complex Numbers",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Euler Form: z = r e^{iθ} = r(cos θ + i sin θ)",
      "Cube Roots of Unity: 1 + ω + ω² = 0, ω³ = 1",
      "Triangle Inequality: ||z₁| − |z₂|| ≤ |z₁ + z₂| ≤ |z₁| + |z₂|",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Quadratic Equations",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "α + β = −b/a; αβ = c/a",
      "α³ + β³ = (α + β)³ − 3αβ(α + β)",
      "Both roots > k ⇒ D ≥ 0, a·f(k) > 0, −b/(2a) > k",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Permutations & Combinations",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Circular Permutations = (n − 1)!",
      "Beggar's Method (non-negative): ⁿ⁺ʳ⁻¹Cᵣ₋₁",
      "Derangement: D_n = n! (1 − 1/1! + 1/2! − ... + (−1)ⁿ/n!)",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Binomial Theorem",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "General Term: T_{r+1} = ⁿCᵣ x^{n−r} y^r",
      "Sum of Coefficients: 2ⁿ",
      "Sum of Odd/Even Coefficients: 2^{n−1}",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Sequences & Series",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 6%",
    keyFormulas: [
      "T_n = S_n − S_{n−1}",
      "Infinite GP Sum: S_∞ = a / (1 − r) for |r| < 1",
      "AM ≥ GM ≥ HM (positive reals)",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Coordinate Geometry",
    classLevel: "Class 11",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 10%",
    keyFormulas: [
      "Distance Point to Line: |ax₁ + by₁ + c| / √(a² + b²)",
      "Parabola y² = 4ax: Latus Rectum = 4a",
      "Ellipse: e = √(1 − b²/a²); Hyperbola: e = √(1 + b²/a²)",
    ],
  },

  // ==================== MATHEMATICS: CLASS 12 ====================
  {
    subject: "Mathematics",
    chapter: "Matrices & Determinants",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 7%",
    keyFormulas: [
      "|adj(A)| = |A|^{n−1}",
      "|kA| = kⁿ |A| (n × n matrix)",
      "A · adj(A) = |A| · I",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Trigonometry",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 4–5%",
    keyFormulas: [
      "sin⁻¹x + cos⁻¹x = π/2 for x ∈ [−1, 1]",
      "tan⁻¹x + tan⁻¹y = tan⁻¹((x + y)/(1 − xy)) (xy < 1)",
      "Range of a cos θ + b sin θ is [−√(a²+b²), √(a²+b²)]",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Differential Calculus",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 9%",
    keyFormulas: [
      "lim_{x→0} (sin x)/x = 1; lim_{x→0} (1 + x)^{1/x} = e",
      "L'Hôpital's Rule for 0/0 or ∞/∞",
      "Local Minima: f'(c) = 0 and f''(c) > 0",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Integral Calculus",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 9%",
    keyFormulas: [
      "King's Rule: ∫₀ᵃ f(x)dx = ∫₀ᵃ f(a − x)dx",
      "∫ eˣ [f(x) + f'(x)] dx = eˣ f(x) + C",
      "Leibniz Rule: d/dx ∫_{g(x)}^{h(x)} f(t)dt",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Differential Equations",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 5%",
    keyFormulas: [
      "Linear ODE: dy/dx + Py = Q ⇒ IF = e^{∫P dx}",
      "Solution: y · IF = ∫(Q · IF)dx + C",
      "Area Between Curves: ∫ₐᵇ |f(x) − g(x)| dx",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Vectors & 3D",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "Very High · 8%",
    keyFormulas: [
      "Projection of b on a = (a · b) / |a|",
      "Lagrange Identity: |a × b|² + (a · b)² = |a|²|b|²",
      "Skew Lines Shortest Distance: |(a₂−a₁)·(b₁×b₂)| / |b₁×b₂|",
    ],
  },
  {
    subject: "Mathematics",
    chapter: "Probability & Statistics",
    classLevel: "Class 12",
    exams: ["JEE Main", "JEE Advanced"],
    weightage: "High · 6%",
    keyFormulas: [
      "Bayes' Theorem: P(A|B) = P(B|A)P(A) / P(B)",
      "Variance σ² = (Σx_i² / n) − x̄²",
      "Binomial Mean = np, Variance = npq",
    ],
  },
];

export const NTA_SYLLABUS: SyllabusChapter[] = NTA_CHAPTER_CATALOG.map(
  (item) => ({
    subject: item.subject,
    chapter: `${item.chapter} (${item.classLevel})`,
    weightage: `${item.weightage} · ${
      item.exams.length === 2 ? "Main & Adv" : "JEE Main"
    }`,
    keyFormulas: item.keyFormulas,
  })
);
