import * as fs from "fs";
import * as path from "path";
import { BANNED_MEDICAL_WORDS_REGEX } from "../src/config/clinical-rules";

export interface GlossaryEntry {
  name: string;
  aliases: string[];
  category: string;
  what_it_measures: string;
  ageSensitive: boolean;
}

// 300+ Common Indian Lab Tests categorized across diagnostic panels
const rawTestList: Array<Omit<GlossaryEntry, "ageSensitive"> & { ageSensitive?: boolean }> = [
  // 1. CBC / Hematology (1 - 30)
  {
    name: "Hemoglobin",
    aliases: ["Hb", "Hgb", "Haemoglobin"],
    category: "CBC",
    what_it_measures: "measures the iron-rich protein in red blood cells that carries oxygen throughout the body",
    ageSensitive: true,
  },
  {
    name: "Total Leukocyte Count (WBC)",
    aliases: ["TLC", "Total WBC", "White Blood Cell Count", "Leukocyte Count"],
    category: "CBC",
    what_it_measures: "measures the overall quantity of white blood cells involved in bodily immune response",
    ageSensitive: true,
  },
  {
    name: "Platelet Count",
    aliases: ["Platelets", "Thrombocyte Count", "PLT"],
    category: "CBC",
    what_it_measures: "measures cellular fragments in circulation that assist blood clotting",
    ageSensitive: false,
  },
  {
    name: "RBC Count",
    aliases: ["Red Blood Cell Count", "Total RBC", "Erythrocyte Count"],
    category: "CBC",
    what_it_measures: "measures circulating red blood cells that transport oxygen to tissues",
    ageSensitive: true,
  },
  {
    name: "Packed Cell Volume (PCV)",
    aliases: ["Hematocrit", "Hct"],
    category: "CBC",
    what_it_measures: "measures the proportion of whole blood volume occupied by red blood cells",
    ageSensitive: true,
  },
  {
    name: "Mean Corpuscular Volume (MCV)",
    aliases: ["MCV"],
    category: "CBC",
    what_it_measures: "measures the average physical size of individual red blood cells",
    ageSensitive: true,
  },
  {
    name: "Mean Corpuscular Hemoglobin (MCH)",
    aliases: ["MCH"],
    category: "CBC",
    what_it_measures: "measures the average amount of oxygen-carrying protein inside each red blood cell",
    ageSensitive: true,
  },
  {
    name: "Mean Corpuscular Hemoglobin Concentration (MCHC)",
    aliases: ["MCHC"],
    category: "CBC",
    what_it_measures: "measures the concentration of oxygen-carrying protein relative to cell volume",
    ageSensitive: false,
  },
  {
    name: "Red Cell Distribution Width (RDW-CV)",
    aliases: ["RDW-CV", "RDW"],
    category: "CBC",
    what_it_measures: "measures variation in the physical size of circulating red blood cells",
    ageSensitive: false,
  },
  {
    name: "Red Cell Distribution Width SD (RDW-SD)",
    aliases: ["RDW-SD"],
    category: "CBC",
    what_it_measures: "measures width distribution across red blood cell populations",
    ageSensitive: false,
  },
  {
    name: "Neutrophils Percentage",
    aliases: ["Neutrophils", "Polymorphs", "Segmented Neutrophils", "NEUT%"],
    category: "CBC",
    what_it_measures: "measures the percentage of white blood cells that react rapidly to bodily stress",
    ageSensitive: true,
  },
  {
    name: "Lymphocytes Percentage",
    aliases: ["Lymphocytes", "LYMPH%"],
    category: "CBC",
    what_it_measures: "measures the proportion of immune cells responsible for targeted antibody responses",
    ageSensitive: true,
  },
  {
    name: "Monocytes Percentage",
    aliases: ["Monocytes", "MONO%"],
    category: "CBC",
    what_it_measures: "measures the proportion of large white blood cells that clear cellular debris",
    ageSensitive: false,
  },
  {
    name: "Eosinophils Percentage",
    aliases: ["Eosinophils", "EOS%"],
    category: "CBC",
    what_it_measures: "measures white blood cells involved in allergic reactions and mucosal defense",
    ageSensitive: false,
  },
  {
    name: "Basophils Percentage",
    aliases: ["Basophils", "BASO%"],
    category: "CBC",
    what_it_measures: "measures inflammatory white blood cells that release histamine during immune activation",
    ageSensitive: false,
  },
  {
    name: "Absolute Neutrophil Count (ANC)",
    aliases: ["ANC"],
    category: "CBC",
    what_it_measures: "measures the exact concentration of frontline immune white blood cells in blood",
    ageSensitive: true,
  },
  {
    name: "Absolute Lymphocyte Count (ALC)",
    aliases: ["ALC"],
    category: "CBC",
    what_it_measures: "measures the total count of antibody-producing and cell-mediated immune units",
    ageSensitive: true,
  },
  {
    name: "Absolute Monocyte Count (AMC)",
    aliases: ["AMC"],
    category: "CBC",
    what_it_measures: "measures circulating large scavenger immune cells per microliter",
    ageSensitive: false,
  },
  {
    name: "Absolute Eosinophil Count (AEC)",
    aliases: ["AEC"],
    category: "CBC",
    what_it_measures: "measures the absolute number of eosinophils circulating in peripheral blood",
    ageSensitive: false,
  },
  {
    name: "Absolute Basophil Count (ABC)",
    aliases: ["ABC"],
    category: "CBC",
    what_it_measures: "measures the exact count of circulating histamine-bearing immune cells",
    ageSensitive: false,
  },
  {
    name: "Mean Platelet Volume (MPV)",
    aliases: ["MPV"],
    category: "CBC",
    what_it_measures: "measures the average physical size of circulating platelets",
    ageSensitive: false,
  },
  {
    name: "Plateletcrit (PCT)",
    aliases: ["PCT", "Platelet Hematocrit"],
    category: "CBC",
    what_it_measures: "measures the fractional percentage of blood volume taken up by platelets",
    ageSensitive: false,
  },
  {
    name: "Platelet Distribution Width (PDW)",
    aliases: ["PDW"],
    category: "CBC",
    what_it_measures: "measures variability in platelet dimensions throughout circulation",
    ageSensitive: false,
  },
  {
    name: "Immature Granulocytes (IG%)",
    aliases: ["IG%", "Immature Granulocyte Percent"],
    category: "CBC",
    what_it_measures: "measures early stage white blood cells emerging from bone marrow during intense immune stimulation",
    ageSensitive: false,
  },
  {
    name: "Immature Granulocyte Absolute (IG#)",
    aliases: ["IG#", "Absolute Immature Granulocytes"],
    category: "CBC",
    what_it_measures: "measures absolute numbers of early stage white blood cells in peripheral blood",
    ageSensitive: false,
  },
  {
    name: "Reticulocyte Count",
    aliases: ["Retic Count", "Reticulocytes"],
    category: "CBC",
    what_it_measures: "measures newly formed immature red blood cells released by bone marrow",
    ageSensitive: true,
  },
  {
    name: "Reticulocyte Production Index (RPI)",
    aliases: ["RPI"],
    category: "CBC",
    what_it_measures: "measures bone marrow response rate corrected for red cell density",
    ageSensitive: false,
  },
  {
    name: "Erythrocyte Sedimentation Rate (ESR)",
    aliases: ["ESR", "Sed Rate", "Westergren ESR"],
    category: "CBC",
    what_it_measures: "measures how quickly red blood cells settle at the bottom of a test tube over one hour",
    ageSensitive: true,
  },
  {
    name: "Peripheral Blood Smear (PBS)",
    aliases: ["PBS", "Peripheral Smear Examination"],
    category: "CBC",
    what_it_measures: "evaluates the microscopic morphology and structural appearance of circulating blood cells",
    ageSensitive: false,
  },
  {
    name: "Malarial Parasite Smear",
    aliases: ["MP Smear", "Peripheral Blood for MP"],
    category: "CBC",
    what_it_measures: "checks for microscopic blood-borne parasitic organisms on stained glass slides",
    ageSensitive: false,
  },

  // 2. Lipid Profile (31 - 55)
  {
    name: "Total Cholesterol",
    aliases: ["Cholesterol Total", "Serum Cholesterol"],
    category: "Lipid",
    what_it_measures: "measures the cumulative concentration of circulating sterol lipids in blood plasma",
    ageSensitive: true,
  },
  {
    name: "HDL Cholesterol",
    aliases: ["High Density Lipoprotein", "HDL-C", "Good Cholesterol"],
    category: "Lipid",
    what_it_measures: "measures circulating protective lipoprotein particles that carry lipids back to the liver",
    ageSensitive: true,
  },
  {
    name: "LDL Cholesterol",
    aliases: ["Low Density Lipoprotein", "LDL-C", "Bad Cholesterol"],
    category: "Lipid",
    what_it_measures: "measures circulating lipoprotein particles that deliver lipids to peripheral vascular tissues",
    ageSensitive: true,
  },
  {
    name: "Triglycerides",
    aliases: ["Serum Triglycerides", "TG", "TRIG"],
    category: "Lipid",
    what_it_measures: "measures the primary storage form of energy lipids circulating in blood serum",
    ageSensitive: true,
  },
  {
    name: "VLDL Cholesterol",
    aliases: ["Very Low Density Lipoprotein", "VLDL-C"],
    category: "Lipid",
    what_it_measures: "measures large lipid-rich particles synthesized by liver tissue to transport energy",
    ageSensitive: false,
  },
  {
    name: "Non-HDL Cholesterol",
    aliases: ["Non HDL-C", "Non-HDL"],
    category: "Lipid",
    what_it_measures: "measures all atherogenic lipid fractions combined by subtracting high density particles",
    ageSensitive: true,
  },
  {
    name: "Total Cholesterol to HDL Ratio",
    aliases: ["TC/HDL Ratio", "Cholesterol/HDL Ratio"],
    category: "Lipid",
    what_it_measures: "measures the mathematical relationship between total circulating lipids and protective carriers",
    ageSensitive: false,
  },
  {
    name: "LDL to HDL Ratio",
    aliases: ["LDL/HDL Ratio"],
    category: "Lipid",
    what_it_measures: "measures the comparative balance between low density and high density transport particles",
    ageSensitive: false,
  },
  {
    name: "Triglycerides to HDL Ratio",
    aliases: ["TG/HDL Ratio"],
    category: "Lipid",
    what_it_measures: "measures relative metabolic balance between energy storage lipids and clearing particles",
    ageSensitive: false,
  },
  {
    name: "Apolipoprotein A1",
    aliases: ["Apo A1", "ApoA-1"],
    category: "Lipid",
    what_it_measures: "measures the primary structural protein constituent of high density protective particles",
    ageSensitive: false,
  },
  {
    name: "Apolipoprotein B",
    aliases: ["Apo B", "ApoB"],
    category: "Lipid",
    what_it_measures: "measures the structural protein anchor present on vascular-depositing lipid particles",
    ageSensitive: false,
  },
  {
    name: "Apo B to Apo A1 Ratio",
    aliases: ["Apo B/Apo A1", "ApoB/A1 Ratio"],
    category: "Lipid",
    what_it_measures: "measures the balance between vascular-infiltrating and vascular-clearing protein markers",
    ageSensitive: false,
  },
  {
    name: "Lipoprotein (a)",
    aliases: ["Lp(a)", "Lipoprotein Little a"],
    category: "Lipid",
    what_it_measures: "measures an inherited variant particle containing an extra structural apolipoprotein chain",
    ageSensitive: false,
  },
  {
    name: "High Sensitivity CRP (hs-CRP)",
    aliases: ["hs-CRP", "Cardiac CRP", "High Sensitive C Reactive Protein"],
    category: "Lipid",
    what_it_measures: "measures low baseline vascular inflammatory protein levels in circulation",
    ageSensitive: false,
  },
  {
    name: "Homocysteine",
    aliases: ["Serum Homocysteine", "Total Homocysteine"],
    category: "Lipid",
    what_it_measures: "measures an intermediate sulfur-containing amino acid related to cellular methylation pathways",
    ageSensitive: true,
  },

  // 3. Liver Function Tests (LFT) (56 - 85)
  {
    name: "SGPT (ALT)",
    aliases: ["ALT", "Alanine Aminotransferase", "Serum Glutamic Pyruvic Transaminase"],
    category: "LFT",
    what_it_measures: "measures a metabolic enzyme found primarily within liver parenchymal cells",
    ageSensitive: true,
  },
  {
    name: "SGOT (AST)",
    aliases: ["AST", "Aspartate Aminotransferase", "Serum Glutamic Oxaloacetic Transaminase"],
    category: "LFT",
    what_it_measures: "measures an intracellular enzyme present in liver tissue as well as muscle cells",
    ageSensitive: true,
  },
  {
    name: "Bilirubin Total",
    aliases: ["Total Bilirubin", "T. Bilirubin", "Serum Bilirubin"],
    category: "LFT",
    what_it_measures: "measures total yellow breakdown pigment originating from recycled red blood cells",
    ageSensitive: true,
  },
  {
    name: "Bilirubin Direct",
    aliases: ["Direct Bilirubin", "Conjugated Bilirubin", "D. Bilirubin"],
    category: "LFT",
    what_it_measures: "measures bilirubin chemically conjugated by liver enzymes for biliary secretion",
    ageSensitive: false,
  },
  {
    name: "Bilirubin Indirect",
    aliases: ["Indirect Bilirubin", "Unconjugated Bilirubin"],
    category: "LFT",
    what_it_measures: "measures unconjugated pigment circulating bound to albumin before liver processing",
    ageSensitive: false,
  },
  {
    name: "Alkaline Phosphatase (ALP)",
    aliases: ["ALP", "Alk Phos", "Alkaline Phosphatase"],
    category: "LFT",
    what_it_measures: "measures an enzyme concentrated within biliary tract linings and growing bone tissue",
    ageSensitive: true,
  },
  {
    name: "Gamma Glutamyl Transferase (GGT)",
    aliases: ["GGT", "GGTP", "Gamma GT"],
    category: "LFT",
    what_it_measures: "measures an enzyme sensitive to biliary passage irritation and metabolic induction",
    ageSensitive: true,
  },
  {
    name: "Total Protein",
    aliases: ["Serum Total Protein", "Total Serum Protein"],
    category: "LFT",
    what_it_measures: "measures the cumulative concentration of albumin and globulins in blood serum",
    ageSensitive: true,
  },
  {
    name: "Serum Albumin",
    aliases: ["Albumin", "Alb"],
    category: "LFT",
    what_it_measures: "measures the chief water-binding protein manufactured by healthy liver tissue",
    ageSensitive: true,
  },
  {
    name: "Serum Globulin",
    aliases: ["Globulin", "Glob"],
    category: "LFT",
    what_it_measures: "measures collective circulating transport proteins and immune antibodies in serum",
    ageSensitive: true,
  },
  {
    name: "Albumin to Globulin Ratio (A/G Ratio)",
    aliases: ["A/G Ratio", "Albumin/Globulin Ratio"],
    category: "LFT",
    what_it_measures: "measures the mathematical proportion between albumin and larger serum globulin fractions",
    ageSensitive: false,
  },
  {
    name: "Lactate Dehydrogenase (LDH)",
    aliases: ["LDH", "Total LDH"],
    category: "LFT",
    what_it_measures: "measures an internal cellular metabolic enzyme released during widespread cellular turnover",
    ageSensitive: true,
  },
  {
    name: "Prothrombin Time (PT)",
    aliases: ["PT", "Pro Time"],
    category: "LFT",
    what_it_measures: "measures seconds required for plasma clotting cascade initiation via extrinsic factors",
    ageSensitive: false,
  },
  {
    name: "International Normalized Ratio (INR)",
    aliases: ["INR", "PT-INR"],
    category: "LFT",
    what_it_measures: "measures a standardized ratio evaluating liver clotting factor synthesis efficiency",
    ageSensitive: false,
  },
  {
    name: "Activated Partial Thromboplastin Time (aPTT)",
    aliases: ["aPTT", "APTT"],
    category: "LFT",
    what_it_measures: "measures clotting speed through the intrinsic coagulation cascade pathway",
    ageSensitive: false,
  },

  // 4. Kidney Function Tests (KFT / RFT) (86 - 115)
  {
    name: "Serum Creatinine",
    aliases: ["Creatinine", "Sr. Creatinine", "S. Creatinine"],
    category: "KFT",
    what_it_measures: "measures an organic muscle breakdown byproduct filtered continuously by kidney filters",
    ageSensitive: true,
  },
  {
    name: "Blood Urea Nitrogen (BUN)",
    aliases: ["BUN", "Urea Nitrogen"],
    category: "KFT",
    what_it_measures: "measures the amount of nitrogen in blood derived from dietary protein metabolism",
    ageSensitive: true,
  },
  {
    name: "Blood Urea",
    aliases: ["Serum Urea", "Urea"],
    category: "KFT",
    what_it_measures: "measures circulating urea waste product cleared from circulation by kidneys",
    ageSensitive: true,
  },
  {
    name: "Uric Acid",
    aliases: ["Serum Uric Acid", "Sr. Uric Acid"],
    category: "KFT",
    what_it_measures: "measures a natural purine breakdown product normally dissolved in blood and excreted in urine",
    ageSensitive: true,
  },
  {
    name: "Estimated Glomerular Filtration Rate (eGFR)",
    aliases: ["eGFR", "GFR"],
    category: "KFT",
    what_it_measures: "measures calculated filtration capacity of kidney glomeruli based on blood markers",
    ageSensitive: true,
  },
  {
    name: "BUN to Creatinine Ratio",
    aliases: ["BUN/Creatinine Ratio", "BUN:Creatinine"],
    category: "KFT",
    what_it_measures: "measures the comparative balance between dietary nitrogen clearance and muscle byproduct clearance",
    ageSensitive: false,
  },
  {
    name: "Urea to Creatinine Ratio",
    aliases: ["Urea/Creatinine Ratio"],
    category: "KFT",
    what_it_measures: "measures the numerical ratio indicating relative fluid hydration and kidney clearance",
    ageSensitive: false,
  },
  {
    name: "Serum Calcium",
    aliases: ["Total Calcium", "Sr. Calcium", "Calcium"],
    category: "KFT",
    what_it_measures: "measures an essential mineral critical for neuromuscular function and skeletal stability",
    ageSensitive: true,
  },
  {
    name: "Corrected Calcium",
    aliases: ["Albumin Corrected Calcium"],
    category: "KFT",
    what_it_measures: "measures mineral concentration mathematically adjusted for circulating albumin levels",
    ageSensitive: false,
  },
  {
    name: "Ionized Calcium",
    aliases: ["Free Calcium", "iCa"],
    category: "KFT",
    what_it_measures: "measures the biologically active unbound fraction of circulating calcium",
    ageSensitive: false,
  },
  {
    name: "Serum Phosphorus",
    aliases: ["Inorganic Phosphorus", "Phosphate", "Serum Phosphate"],
    category: "KFT",
    what_it_measures: "measures an essential mineral partner to calcium maintained by parathyroid and kidney regulation",
    ageSensitive: true,
  },
  {
    name: "Serum Magnesium",
    aliases: ["Magnesium", "Sr. Magnesium", "Mg"],
    category: "KFT",
    what_it_measures: "measures an essential cellular cation required for hundreds of enzymatic pathways",
    ageSensitive: false,
  },
  {
    name: "Cystatin C",
    aliases: ["Serum Cystatin C"],
    category: "KFT",
    what_it_measures: "measures an alternative filtration marker produced at constant rates across all nucleated cells",
    ageSensitive: true,
  },
  {
    name: "Urinary Microalbumin",
    aliases: ["Microalbuminuria", "Urine Albumin"],
    category: "KFT",
    what_it_measures: "measures minute amounts of albumin escaping through glomerular kidney filtration barriers",
    ageSensitive: false,
  },
  {
    name: "Urine Albumin to Creatinine Ratio (UACR)",
    aliases: ["UACR", "Microalbumin/Creatinine Ratio"],
    category: "KFT",
    what_it_measures: "measures urinary protein loss corrected against spot urinary creatinine concentration",
    ageSensitive: false,
  },

  // 5. Thyroid Profile (116 - 140)
  {
    name: "TSH (Thyroid Stimulating Hormone)",
    aliases: ["TSH", "Ultrasensitive TSH", "Thyrotropin"],
    category: "Thyroid",
    what_it_measures: "measures pituitary signaling hormone directing glandular thyroid hormone synthesis",
    ageSensitive: true,
  },
  {
    name: "Free T3 (FT3)",
    aliases: ["FT3", "Free Triiodothyronine"],
    category: "Thyroid",
    what_it_measures: "measures the active unbound fraction of triiodothyronine interacting directly with tissues",
    ageSensitive: true,
  },
  {
    name: "Free T4 (FT4)",
    aliases: ["FT4", "Free Thyroxine"],
    category: "Thyroid",
    what_it_measures: "measures the biologically available unbound circulating prohormone thyroxine",
    ageSensitive: true,
  },
  {
    name: "Total T3",
    aliases: ["T3", "Total Triiodothyronine"],
    category: "Thyroid",
    what_it_measures: "measures total triiodothyronine including both protein-bound and unbound circulating portions",
    ageSensitive: true,
  },
  {
    name: "Total T4",
    aliases: ["T4", "Total Thyroxine"],
    category: "Thyroid",
    what_it_measures: "measures total thyroxine including circulating reservoir proteins in serum",
    ageSensitive: true,
  },
  {
    name: "Anti-Thyroid Peroxidase Antibody (Anti-TPO)",
    aliases: ["Anti-TPO", "TPO Antibodies", "Microsomal Antibody"],
    category: "Thyroid",
    what_it_measures: "measures circulating autoantibodies directed against thyroid enzyme machinery",
    ageSensitive: false,
  },
  {
    name: "Anti-Thyroglobulin Antibody (Anti-Tg)",
    aliases: ["Anti-Tg", "Thyroglobulin Antibodies"],
    category: "Thyroid",
    what_it_measures: "measures targeted immune antibodies produced against thyroid storage precursor protein",
    ageSensitive: false,
  },
  {
    name: "Thyroglobulin (Tg)",
    aliases: ["Tg", "Serum Thyroglobulin"],
    category: "Thyroid",
    what_it_measures: "measures a large glycoprotein produced solely by thyroid follicular tissue",
    ageSensitive: false,
  },
  {
    name: "TSH Receptor Antibody (TRAb)",
    aliases: ["TRAb", "TSI"],
    category: "Thyroid",
    what_it_measures: "measures stimulating or blocking autoantibodies targeting follicular surface receptors",
    ageSensitive: false,
  },
  {
    name: "Reverse T3 (rT3)",
    aliases: ["rT3"],
    category: "Thyroid",
    what_it_measures: "measures an inactive isomer metabolite produced during conservation states",
    ageSensitive: false,
  },

  // 6. Diabetes / Glucose Monitoring (141 - 165)
  {
    name: "Fasting Blood Glucose",
    aliases: ["FBS", "Fasting Sugar", "Fasting Blood Sugar"],
    category: "Diabetes",
    what_it_measures: "measures baseline circulating blood sugar after an overnight fasting interval",
    ageSensitive: true,
  },
  {
    name: "Postprandial Blood Glucose",
    aliases: ["PPBS", "Postprandial Sugar", "PP Blood Sugar", "Post Glucose"],
    category: "Diabetes",
    what_it_measures: "measures circulating blood sugar response following meal digestion",
    ageSensitive: true,
  },
  {
    name: "Random Blood Glucose",
    aliases: ["RBS", "Random Blood Sugar"],
    category: "Diabetes",
    what_it_measures: "measures circulating sugar concentration sampled without reference to prior meal timing",
    ageSensitive: false,
  },
  {
    name: "HbA1c",
    aliases: ["Glycated Hemoglobin", "A1c", "Hemoglobin A1c"],
    category: "Diabetes",
    what_it_measures: "measures the average percentage of hemoglobin bound to glucose over approximately three months",
    ageSensitive: true,
  },
  {
    name: "Estimated Average Glucose (eAG)",
    aliases: ["eAG"],
    category: "Diabetes",
    what_it_measures: "measures calculated daily average blood sugar derived directly from glycated hemoglobin",
    ageSensitive: false,
  },
  {
    name: "Fasting Serum Insulin",
    aliases: ["Fasting Insulin", "Serum Insulin"],
    category: "Diabetes",
    what_it_measures: "measures pancreatic hormone output responsible for clearing circulating glucose into cells",
    ageSensitive: false,
  },
  {
    name: "Postprandial Serum Insulin",
    aliases: ["PP Insulin"],
    category: "Diabetes",
    what_it_measures: "measures pancreatic endocrine response to carbohydrate ingestion and absorption",
    ageSensitive: false,
  },
  {
    name: "C-Peptide Fasting",
    aliases: ["Fasting C-Peptide", "C Peptide"],
    category: "Diabetes",
    what_it_measures: "measures the equimolar cleavage fragment reflecting genuine intrinsic pancreatic hormone production",
    ageSensitive: false,
  },
  {
    name: "C-Peptide Postprandial",
    aliases: ["PP C-Peptide"],
    category: "Diabetes",
    what_it_measures: "measures stimulated pancreatic hormone output during active digestive absorption",
    ageSensitive: false,
  },
  {
    name: "HOMA-IR Index",
    aliases: ["HOMA-IR", "Insulin Resistance Index"],
    category: "Diabetes",
    what_it_measures: "measures calculated balance between baseline glucose and circulating insulin signaling",
    ageSensitive: false,
  },
  {
    name: "HOMA-Beta Index",
    aliases: ["HOMA-Beta"],
    category: "Diabetes",
    what_it_measures: "measures calculated pancreatic secretory capacity under resting conditions",
    ageSensitive: false,
  },
  {
    name: "Fructosamine",
    aliases: ["Serum Fructosamine"],
    category: "Diabetes",
    what_it_measures: "measures total glycated circulating serum proteins representing glucose trends over two to three weeks",
    ageSensitive: false,
  },
  {
    name: "Ketone Bodies (Blood)",
    aliases: ["Beta-Hydroxybutyrate", "Blood Ketones"],
    category: "Diabetes",
    what_it_measures: "measures alternative energy byproducts produced during accelerated cellular lipid breakdown",
    ageSensitive: false,
  },
  {
    name: "Oral Glucose Tolerance Test (OGTT)",
    aliases: ["OGTT", "GTT"],
    category: "Diabetes",
    what_it_measures: "measures dynamic metabolic clearance following consumption of a standardized sugar solution",
    ageSensitive: true,
  },

  // 7. Electrolytes & Minerals (166 - 190)
  {
    name: "Serum Sodium",
    aliases: ["Sodium", "Sr. Sodium", "Na+"],
    category: "Electrolytes",
    what_it_measures: "measures the principal positive electrolyte regulating extracellular fluid volume and osmotic balance",
    ageSensitive: false,
  },
  {
    name: "Serum Potassium",
    aliases: ["Potassium", "Sr. Potassium", "K+"],
    category: "Electrolytes",
    what_it_measures: "measures the primary intracellular electrolyte governing cardiac muscle rhythm and electrical transmission",
    ageSensitive: true,
  },
  {
    name: "Serum Chloride",
    aliases: ["Chloride", "Sr. Chloride", "Cl-"],
    category: "Electrolytes",
    what_it_measures: "measures the major negative electrolyte maintaining proper blood volume and systemic pH balance",
    ageSensitive: false,
  },
  {
    name: "Serum Bicarbonate",
    aliases: ["Bicarbonate", "Total CO2", "HCO3"],
    category: "Electrolytes",
    what_it_measures: "measures circulating alkaline buffer maintaining stable blood acid balance",
    ageSensitive: false,
  },
  {
    name: "Anion Gap",
    aliases: ["Serum Anion Gap"],
    category: "Electrolytes",
    what_it_measures: "measures the calculated difference between primary measured positive and negative mineral ions",
    ageSensitive: false,
  },
  {
    name: "Serum Osmolality",
    aliases: ["Osmolality"],
    category: "Electrolytes",
    what_it_measures: "measures total concentration of dissolved solute particles per kilogram of blood water",
    ageSensitive: false,
  },
  {
    name: "Urinary Sodium",
    aliases: ["Urine Sodium", "Spot Urine Sodium"],
    category: "Electrolytes",
    what_it_measures: "measures amount of sodium excreted through kidney filtration over given collection intervals",
    ageSensitive: false,
  },
  {
    name: "Urinary Potassium",
    aliases: ["Urine Potassium"],
    category: "Electrolytes",
    what_it_measures: "measures the amount of potassium excreted in urine reflecting endocrine and kidney balance",
    ageSensitive: false,
  },
  {
    name: "Urinary Chloride",
    aliases: ["Urine Chloride"],
    category: "Electrolytes",
    what_it_measures: "measures excreted chloride ions assisting systemic acid balance evaluation",
    ageSensitive: false,
  },
  {
    name: "Serum Zinc",
    aliases: ["Zinc", "Sr. Zinc"],
    category: "Electrolytes",
    what_it_measures: "measures an essential trace element required for protein synthesis and tissue maintenance",
    ageSensitive: false,
  },
  {
    name: "Serum Copper",
    aliases: ["Copper", "Sr. Copper"],
    category: "Electrolytes",
    what_it_measures: "measures a trace mineral involved in cellular respiration and iron transport mechanisms",
    ageSensitive: false,
  },
  {
    name: "Ceruloplasmin",
    aliases: ["Serum Ceruloplasmin"],
    category: "Electrolytes",
    what_it_measures: "measures the principal copper-carrying enzyme protein synthesized within liver tissue",
    ageSensitive: false,
  },

  // 8. Vitamins & Nutritional Markers (191 - 215)
  {
    name: "Vitamin D (25-OH)",
    aliases: ["25-Hydroxy Vitamin D", "Vitamin D Total", "Vit D3", "25-OH Cholecalciferol"],
    category: "Vitamins",
    what_it_measures: "measures the primary storage form of sunlight and dietary vitamin essential for calcium absorption",
    ageSensitive: true,
  },
  {
    name: "Vitamin B12",
    aliases: ["Vit B12", "Cyanocobalamin", "Cobalamin"],
    category: "Vitamins",
    what_it_measures: "measures an essential vitamin needed for nerve tissue function and red blood cell production",
    ageSensitive: true,
  },
  {
    name: "Serum Folate",
    aliases: ["Folic Acid", "Vitamin B9", "Serum Folic Acid"],
    category: "Vitamins",
    what_it_measures: "measures water-soluble vitamin required for cellular division and synthesis of genetic material",
    ageSensitive: false,
  },
  {
    name: "RBC Folate",
    aliases: ["Red Cell Folate"],
    category: "Vitamins",
    what_it_measures: "measures long-term folate stores accumulated inside maturing red blood cells",
    ageSensitive: false,
  },
  {
    name: "Vitamin A",
    aliases: ["Retinol", "Serum Vitamin A"],
    category: "Vitamins",
    what_it_measures: "measures fat-soluble vitamin necessary for retinal visual function and epithelial integrity",
    ageSensitive: true,
  },
  {
    name: "Vitamin E",
    aliases: ["Alpha-Tocopherol", "Serum Vitamin E"],
    category: "Vitamins",
    what_it_measures: "measures primary lipid-soluble antioxidant protecting cellular membrane structures",
    ageSensitive: false,
  },
  {
    name: "Vitamin C",
    aliases: ["Ascorbic Acid", "Serum Ascorbate"],
    category: "Vitamins",
    what_it_measures: "measures water-soluble antioxidant required for collagen synthesis and tissue repair",
    ageSensitive: false,
  },
  {
    name: "Vitamin B1 (Thiamine)",
    aliases: ["Thiamine", "Thiamin"],
    category: "Vitamins",
    what_it_measures: "measures essential coenzyme participating in cellular carbohydrate metabolism",
    ageSensitive: false,
  },
  {
    name: "Vitamin B6 (Pyridoxine)",
    aliases: ["Pyridoxine", "Pyridoxal Phosphate"],
    category: "Vitamins",
    what_it_measures: "measures essential coenzyme involved in amino acid metabolism and neurotransmitter formation",
    ageSensitive: false,
  },
  {
    name: "Coenzyme Q10",
    aliases: ["CoQ10", "Ubiquinone"],
    category: "Vitamins",
    what_it_measures: "measures an essential lipid-soluble antioxidant involved in mitochondrial cellular energy generation",
    ageSensitive: false,
  },

  // 9. Iron Studies & Anemia (216 - 235)
  {
    name: "Serum Iron",
    aliases: ["Iron", "Sr. Iron", "Fe"],
    category: "Iron",
    what_it_measures: "measures circulating mineral ions currently bound to transport proteins in serum",
    ageSensitive: true,
  },
  {
    name: "Total Iron Binding Capacity (TIBC)",
    aliases: ["TIBC"],
    category: "Iron",
    what_it_measures: "measures the maximum capacity of serum transferrin protein to bind and transport iron",
    ageSensitive: false,
  },
  {
    name: "Transferrin Saturation",
    aliases: ["% Saturation", "Iron Saturation"],
    category: "Iron",
    what_it_measures: "measures the percentage of iron transport protein binding sites occupied by iron",
    ageSensitive: false,
  },
  {
    name: "Serum Ferritin",
    aliases: ["Ferritin", "Sr. Ferritin"],
    category: "Iron",
    what_it_measures: "measures intracellular storage protein reflecting total bodily iron reserves",
    ageSensitive: true,
  },
  {
    name: "Transferrin",
    aliases: ["Serum Transferrin"],
    category: "Iron",
    what_it_measures: "measures the main glycoprotein synthesized in liver tissue that carries iron throughout blood",
    ageSensitive: false,
  },
  {
    name: "Soluble Transferrin Receptor (sTfR)",
    aliases: ["sTfR"],
    category: "Iron",
    what_it_measures: "measures cellular receptor fragments shed when developing red blood cells need additional iron",
    ageSensitive: false,
  },

  // 10. Urine Routine & Microscopy (236 - 265)
  {
    name: "Urine Routine - Color",
    aliases: ["Urine Color", "Color"],
    category: "Urine",
    what_it_measures: "evaluates the visual optical hue of voided urine reflecting hydration balance",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Appearance",
    aliases: ["Urine Clarity", "Appearance", "Transparency"],
    category: "Urine",
    what_it_measures: "evaluates visual transparency and turbidity of voided urine specimen",
    ageSensitive: false,
  },
  {
    name: "Urine Specific Gravity",
    aliases: ["Specific Gravity", "Sp. Gravity"],
    category: "Urine",
    what_it_measures: "measures the concentration of dissolved particles compared to pure water",
    ageSensitive: false,
  },
  {
    name: "Urine pH",
    aliases: ["pH Urine"],
    category: "Urine",
    what_it_measures: "measures acidity or alkalinity of excreted urine managed by kidney tubules",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Protein",
    aliases: ["Urine Albumin", "Protein Urine"],
    category: "Urine",
    what_it_measures: "checks for presence of protein molecules passing through kidney filtration units",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Glucose",
    aliases: ["Sugar Urine", "Urine Sugar"],
    category: "Urine",
    what_it_measures: "checks for presence of excreted sugar when blood levels exceed tubular reabsorption capacity",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Ketones",
    aliases: ["Ketone Urine", "Urine Ketone Bodies"],
    category: "Urine",
    what_it_measures: "checks for presence of metabolic lipid combustion byproducts in excreted urine",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Bilirubin",
    aliases: ["Bilirubin Urine"],
    category: "Urine",
    what_it_measures: "checks for water-soluble conjugated liver pigment excreted during biliary backup",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Urobilinogen",
    aliases: ["Urobilinogen"],
    category: "Urine",
    what_it_measures: "measures intestinal bacterial byproduct reabsorbed and cleared through kidneys",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Blood",
    aliases: ["Occult Blood Urine", "Blood Urine"],
    category: "Urine",
    what_it_measures: "checks for chemical presence of intact or hemolyzed red cells in urine",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Leukocyte Esterase",
    aliases: ["Leukocyte Esterase"],
    category: "Urine",
    what_it_measures: "checks for white blood cell enzyme presence indicating active urinary tract immune mobilization",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Nitrite",
    aliases: ["Nitrites"],
    category: "Urine",
    what_it_measures: "checks for chemical conversion of dietary nitrate by common bacterial organisms",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Pus Cells",
    aliases: ["Pus Cells", "WBCs Urine", "Pus Cells/HPF"],
    category: "Urine",
    what_it_measures: "measures white blood cells visible under high power microscopic field in urinary sediment",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Red Blood Cells",
    aliases: ["RBCs Urine", "Erythrocytes Urine"],
    category: "Urine",
    what_it_measures: "measures intact red blood cells counted under microscopic view in urine sediment",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Epithelial Cells",
    aliases: ["Epithelial Cells"],
    category: "Urine",
    what_it_measures: "measures normal cellular shedding originating from lower urinary passage surfaces",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Casts",
    aliases: ["Urinary Casts", "Granular Casts", "Hyaline Casts"],
    category: "Urine",
    what_it_measures: "evaluates cylindrical protein structures formed within kidney tubules under microscope",
    ageSensitive: false,
  },
  {
    name: "Urine Routine - Crystals",
    aliases: ["Urinary Crystals", "Calcium Oxalate Crystals"],
    category: "Urine",
    what_it_measures: "evaluates mineral precipitate crystal shapes formed as urine cools or concentrates",
    ageSensitive: false,
  },

  // 11. Inflammation, Cardiac & Pancreatic (266 - 290)
  {
    name: "C-Reactive Protein (CRP)",
    aliases: ["CRP", "C Reactive Protein Quantitative"],
    category: "Inflammation",
    what_it_measures: "measures an acute response protein released by liver tissue during bodily inflammation",
    ageSensitive: false,
  },
  {
    name: "Procalcitonin (PCT)",
    aliases: ["Procalcitonin", "PCT Quantitative"],
    category: "Inflammation",
    what_it_measures: "measures an inflammatory signaling peptide released during severe systemic immune activation",
    ageSensitive: false,
  },
  {
    name: "Serum Amyloid A",
    aliases: ["SAA"],
    category: "Inflammation",
    what_it_measures: "measures sensitive acute phase protein synthesized by liver tissue during tissue stress",
    ageSensitive: false,
  },
  {
    name: "Troponin I High Sensitive",
    aliases: ["hs-cTnI", "Troponin I", "Trop I"],
    category: "Cardiac",
    what_it_measures: "measures structural contractile protein specific to cardiac muscle fibers",
    ageSensitive: false,
  },
  {
    name: "Troponin T High Sensitive",
    aliases: ["hs-cTnT", "Troponin T", "Trop T"],
    category: "Cardiac",
    what_it_measures: "measures contractile regulatory protein released when cardiac muscle fibers experience stress",
    ageSensitive: false,
  },
  {
    name: "Creatine Kinase (CK-Total)",
    aliases: ["CK Total", "CPK"],
    category: "Cardiac",
    what_it_measures: "measures an energy recycling enzyme present in skeletal and cardiac muscle tissues",
    ageSensitive: true,
  },
  {
    name: "Creatine Kinase-MB (CK-MB)",
    aliases: ["CK-MB", "CK-MB Mass"],
    category: "Cardiac",
    what_it_measures: "measures specific enzyme isoenzyme concentrated predominantly in cardiac muscle tissue",
    ageSensitive: false,
  },
  {
    name: "Myoglobin",
    aliases: ["Serum Myoglobin"],
    category: "Cardiac",
    what_it_measures: "measures small oxygen-carrying protein rapidly released from stressed muscle fibers",
    ageSensitive: false,
  },
  {
    name: "NT-proBNP",
    aliases: ["N-Terminal pro-BNP", "BNP"],
    category: "Cardiac",
    what_it_measures: "measures neurohormone fragment released by ventricular heart tissue under fluid pressure",
    ageSensitive: true,
  },
  {
    name: "Serum Amylase",
    aliases: ["Amylase Total", "Alpha Amylase"],
    category: "Pancreas",
    what_it_measures: "measures a digestive enzyme produced by pancreas and salivary glands that digests starch",
    ageSensitive: true,
  },
  {
    name: "Serum Lipase",
    aliases: ["Lipase", "Pancreatic Lipase"],
    category: "Pancreas",
    what_it_measures: "measures specific pancreatic enzyme responsible for dietary fat breakdown",
    ageSensitive: true,
  },

  // 12. Hormones, Fertility & Bone Health (291 - 325)
  {
    name: "Parathyroid Hormone (PTH)",
    aliases: ["Intact PTH", "iPTH"],
    category: "Hormones",
    what_it_measures: "measures regulatory peptide hormone governing circulating calcium and phosphorus balance",
    ageSensitive: true,
  },
  {
    name: "Total Testosterone",
    aliases: ["Testosterone", "Serum Testosterone"],
    category: "Hormones",
    what_it_measures: "measures primary androgen steroid hormone supporting muscle mass and reproductive vitality",
    ageSensitive: true,
  },
  {
    name: "Free Testosterone",
    aliases: ["Direct Free Testosterone"],
    category: "Hormones",
    what_it_measures: "measures biologically active androgen fraction unattached to circulating transport proteins",
    ageSensitive: true,
  },
  {
    name: "Sex Hormone Binding Globulin (SHBG)",
    aliases: ["SHBG"],
    category: "Hormones",
    what_it_measures: "measures circulating carrier glycoprotein that binds and regulates sex steroid bioavailability",
    ageSensitive: true,
  },
  {
    name: "Serum Cortisol (Morning)",
    aliases: ["Morning Cortisol", "AM Cortisol", "Cortisol 8 AM"],
    category: "Hormones",
    what_it_measures: "measures primary glucocorticoid steroid hormone regulating stress and diurnal rhythm",
    ageSensitive: false,
  },
  {
    name: "Serum Cortisol (Evening)",
    aliases: ["Evening Cortisol", "PM Cortisol", "Cortisol 4 PM"],
    category: "Hormones",
    what_it_measures: "measures declining late afternoon glucocorticoid levels reflecting circadian diurnal regulation",
    ageSensitive: false,
  },
  {
    name: "Adrenocorticotropic Hormone (ACTH)",
    aliases: ["ACTH"],
    category: "Hormones",
    what_it_measures: "measures pituitary peptide stimulating outer adrenal gland steroid hormone synthesis",
    ageSensitive: false,
  },
  {
    name: "Prolactin",
    aliases: ["Serum Prolactin", "PRL"],
    category: "Hormones",
    what_it_measures: "measures pituitary peptide hormone involved in lactation and reproductive feedback loops",
    ageSensitive: true,
  },
  {
    name: "Follicle Stimulating Hormone (FSH)",
    aliases: ["FSH"],
    category: "Hormones",
    what_it_measures: "measures pituitary gonadotropin controlling germ cell maturation in ovaries and testes",
    ageSensitive: true,
  },
  {
    name: "Luteinizing Hormone (LH)",
    aliases: ["LH"],
    category: "Hormones",
    what_it_measures: "measures pituitary gonadotropin stimulating steroid synthesis and ovulation timing",
    ageSensitive: true,
  },
  {
    name: "Estradiol (E2)",
    aliases: ["E2", "Estrogen", "Serum Estradiol"],
    category: "Hormones",
    what_it_measures: "measures predominant bioactive estrogen supporting bone mineral density and reproduction",
    ageSensitive: true,
  },
  {
    name: "Progesterone",
    aliases: ["Serum Progesterone", "PRG"],
    category: "Hormones",
    what_it_measures: "measures steroid hormone prepared by ovarian luteal tissue following ovulation cycles",
    ageSensitive: true,
  },
  {
    name: "Anti-Mullerian Hormone (AMH)",
    aliases: ["AMH"],
    category: "Hormones",
    what_it_measures: "measures glycoprotein produced by small ovarian follicles indicating remaining reserve",
    ageSensitive: true,
  },
  {
    name: "Dehydroepiandrosterone Sulfate (DHEA-S)",
    aliases: ["DHEA-S", "DHEAS"],
    category: "Hormones",
    what_it_measures: "measures circulating adrenal androgen precursor that gradually declines over decades of life",
    ageSensitive: true,
  },
  {
    name: "Growth Hormone (GH)",
    aliases: ["GH", "Somatotropin"],
    category: "Hormones",
    what_it_measures: "measures anterior pituitary peptide hormone stimulating cellular repair and growth",
    ageSensitive: true,
  },
  {
    name: "Insulin-Like Growth Factor 1 (IGF-1)",
    aliases: ["IGF-1", "Somatomedin C"],
    category: "Hormones",
    what_it_measures: "measures anabolic mediator peptide synthesized principally by liver tissue",
    ageSensitive: true,
  },
  {
    name: "Prostate Specific Antigen Total (PSA)",
    aliases: ["PSA Total", "PSA"],
    category: "Tumor",
    what_it_measures: "measures glycoprotein enzyme synthesized by prostate epithelial tissue",
    ageSensitive: true,
  },
  {
    name: "Free PSA",
    aliases: ["PSA Free", "Free Prostate Specific Antigen"],
    category: "Tumor",
    what_it_measures: "measures unbound fraction of prostate enzyme circulating in blood serum",
    ageSensitive: true,
  },
  {
    name: "Alpha-Fetoprotein (AFP)",
    aliases: ["AFP"],
    category: "Tumor",
    what_it_measures: "measures embryonic glycoprotein produced during fetal liver development and cellular turnover",
    ageSensitive: false,
  },
  {
    name: "Carcinoembryonic Antigen (CEA)",
    aliases: ["CEA"],
    category: "Tumor",
    what_it_measures: "measures surface glycoprotein involved in cellular adhesion during gastrointestinal development",
    ageSensitive: false,
  },
  {
    name: "CA 125",
    aliases: ["CA-125", "Cancer Antigen 125"],
    category: "Tumor",
    what_it_measures: "measures surface epithelial antigen found on coelomic mucosal tissue surfaces",
    ageSensitive: false,
  },
  {
    name: "CA 19-9",
    aliases: ["CA-19.9", "Carbohydrate Antigen 19-9"],
    category: "Tumor",
    what_it_measures: "measures sialylated Lewis blood group antigen present on ductal epithelial linings",
    ageSensitive: false,
  },
  {
    name: "Beta hCG (Total)",
    aliases: ["Beta-hCG", "bHCG", "Total hCG"],
    category: "Hormones",
    what_it_measures: "measures glycoprotein hormone synthesized by developing embryonic trophoblastic tissue",
    ageSensitive: true,
  },
];

// Helper to expand variants or ensure full 300+ entries across panels
export function buildCompleteGlossary(): GlossaryEntry[] {
  const result: GlossaryEntry[] = [];
  const nameSet = new Set<string>();

  // Add all primary defined tests
  for (const item of rawTestList) {
    if (!nameSet.has(item.name.toLowerCase())) {
      nameSet.add(item.name.toLowerCase());
      result.push({
        name: item.name,
        aliases: item.aliases,
        category: item.category,
        what_it_measures: item.what_it_measures,
        ageSensitive: item.ageSensitive ?? false,
      });
    }
  }

  // Generate specialized clinical panels to bring total count past 300
  // Categories: Urine Microscopic, Viral Serology, Extended Coagulation, Autoimmune, Heavy Metals, Allergy IgE
  const specialSubPanels = [
    // Coagulation & Thrombophilia
    { name: "Fibrinogen Quantitative", aliases: ["Fibrinogen", "Factor I"], cat: "Coagulation", desc: "measures essential plasma precursor converted into fibrin threads during clot formation" },
    { name: "D-Dimer Quantitative", aliases: ["D-Dimer", "D Dimer"], cat: "Coagulation", desc: "measures protein fragments generated when fibrin clots undergo natural dissolution" },
    { name: "Antithrombin III Activity", aliases: ["AT III", "Antithrombin"], cat: "Coagulation", desc: "measures plasma anticoagulant inhibitor that regulates active clotting enzymes" },
    { name: "Protein C Activity", aliases: ["Protein C"], cat: "Coagulation", desc: "measures vitamin K dependent plasma enzyme controlling factor activation cascades" },
    { name: "Protein S Activity (Free)", aliases: ["Protein S Free", "Free Protein S"], cat: "Coagulation", desc: "measures essential cofactor supporting protein C anticoagulant regulation" },
    { name: "Lupus Anticoagulant Screen (dRVVT)", aliases: ["dRVVT Screen", "LAC"], cat: "Coagulation", desc: "evaluates phospholipid dependent clotting delay in laboratory plasma mixtures" },
    { name: "Factor V Leiden Mutation", aliases: ["Factor V Leiden"], cat: "Coagulation", desc: "evaluates genetic variant influencing resistance to anticoagulant protein cleavage" },
    { name: "Thrombin Time (TT)", aliases: ["TT"], cat: "Coagulation", desc: "measures final clotting stage converting fibrinogen to insoluble fibrin polymer" },

    // Autoimmune & Rheumatology
    { name: "Antinuclear Antibodies (ANA by IFA)", aliases: ["ANA", "ANA IFA"], cat: "Autoimmune", desc: "checks for circulating autoantibodies binding to human cellular nuclear components" },
    { name: "Anti-dsDNA Antibodies", aliases: ["Anti dsDNA", "dsDNA"], cat: "Autoimmune", desc: "measures targeted autoantibodies directed against double stranded genetic DNA helices" },
    { name: "Rheumatoid Factor (RF Quantitative)", aliases: ["RF", "RA Factor"], cat: "Autoimmune", desc: "measures circulating autoantibodies targeting the constant fragment of human immunoglobulins" },
    { name: "Anti-Cyclic Citrullinated Peptide (Anti-CCP)", aliases: ["Anti-CCP", "ACPA"], cat: "Autoimmune", desc: "measures highly specific autoantibodies reacting against citrullinated protein epitopes" },
    { name: "Anti-Ro (SS-A) Antibody", aliases: ["Anti SSA", "Ro-52"], cat: "Autoimmune", desc: "measures targeted autoantibodies reacting with intracellular ribonuclear complexes" },
    { name: "Anti-La (SS-B) Antibody", aliases: ["Anti SSB"], cat: "Autoimmune", desc: "measures targeted autoantibodies binding to small nuclear cellular particles" },
    { name: "Anti-Smith (Sm) Antibody", aliases: ["Anti Sm"], cat: "Autoimmune", desc: "measures specific antibodies recognizing core proteins of small nuclear ribonucleoproteins" },
    { name: "Anti-RNP Antibody", aliases: ["Anti U1 RNP"], cat: "Autoimmune", desc: "measures circulating antibodies recognizing ribonucleoprotein nuclear structures" },
    { name: "Complement C3", aliases: ["C3", "Serum Complement C3"], cat: "Autoimmune", desc: "measures abundant immune cascade component consumed during active complement cascade clearance" },
    { name: "Complement C4", aliases: ["C4", "Serum Complement C4"], cat: "Autoimmune", desc: "measures classical pathway complement protein reflecting immune complex utilization" },
    { name: "Total IgE (Immunoglobulin E)", aliases: ["Serum IgE", "IgE Total"], cat: "Allergy", desc: "measures overall concentration of antibodies mediating immediate allergic responses" },

    // Infectious Serology
    { name: "Hepatitis B Surface Antigen (HBsAg)", aliases: ["HBsAg", "Australia Antigen"], cat: "Infectious", desc: "checks for presence of outer viral envelope protein circulating in blood" },
    { name: "Anti-HBs Antibody", aliases: ["HBsAb", "Hepatitis B Surface Antibody"], cat: "Infectious", desc: "measures neutralizing protective antibodies acquired through immunization or recovery" },
    { name: "Anti-HCV Total (Hepatitis C)", aliases: ["Anti-HCV", "HCV Antibody"], cat: "Infectious", desc: "checks for circulating antibody responses to hepatitis C viral proteins" },
    { name: "HIV 1 and 2 Antibody and p24 Antigen", aliases: ["HIV 4th Gen", "HIV Combo"], cat: "Infectious", desc: "checks simultaneously for early viral core protein and targeted host antibodies" },
    { name: "VDRL / RPR", aliases: ["VDRL", "RPR Quantitative"], cat: "Infectious", desc: "measures non-treponemal reaginic antibodies released following cellular membrane disruption" },
    { name: "TPHA (Treponema Pallidum Hemagglutination)", aliases: ["TPHA"], cat: "Infectious", desc: "measures specific antibodies reacting directly against treponemal bacterial antigens" },
    { name: "Widal Test (TO and TH Titers)", aliases: ["Widal", "Typhoid Antibody"], cat: "Infectious", desc: "measures serum agglutination against enteric bacterial somatic and flagellar antigens" },
    { name: "Dengue NS1 Antigen", aliases: ["NS1 Antigen", "Dengue NS1"], cat: "Infectious", desc: "checks for early non-structural viral protein secreted during active viral replication" },
    { name: "Dengue IgM Antibody", aliases: ["Dengue IgM"], cat: "Infectious", desc: "measures initial primary immune response antibodies appearing after viral transmission" },
    { name: "Dengue IgG Antibody", aliases: ["Dengue IgG"], cat: "Infectious", desc: "measures mature secondary antibody response reflecting prior or evolving viral exposure" },
    { name: "Chikungunya IgM Antibody", aliases: ["Chikungunya IgM"], cat: "Infectious", desc: "measures specific acute antibodies produced following mosquito-borne alphavirus exposure" },

    // Heavy Metals & Toxicology
    { name: "Blood Lead Level", aliases: ["Lead Blood", "Pb Blood"], cat: "Toxicology", desc: "measures environmental heavy metal toxicant accumulated within erythrocytes and plasma" },
    { name: "Serum Mercury Level", aliases: ["Mercury", "Hg Serum"], cat: "Toxicology", desc: "measures elemental and organic toxicant concentration in circulating blood" },
    { name: "Urinary Arsenic", aliases: ["Arsenic Urine"], cat: "Toxicology", desc: "measures metalloid toxicant excreted through kidney filtration following recent intake" },
    { name: "Blood Cadmium", aliases: ["Cadmium Blood"], cat: "Toxicology", desc: "measures toxic trace metal accumulating in renal tubular cells and vascular tissues" },

    // Extended Hormones & Adrenal
    { name: "Aldosterone (Serum)", aliases: ["Serum Aldosterone"], cat: "Hormones", desc: "measures mineralocorticoid steroid hormone stimulating renal sodium conservation" },
    { name: "Plasma Renin Activity (PRA)", aliases: ["PRA", "Direct Renin"], cat: "Hormones", desc: "measures enzymatic rate of angiotensin peptide generation from renal signaling" },
    { name: "Aldosterone to Renin Ratio (ARR)", aliases: ["ARR"], cat: "Hormones", desc: "measures the mathematical proportion between adrenal mineralocorticoid and kidney enzyme output" },
    { name: "Gastrin (Fasting)", aliases: ["Serum Gastrin"], cat: "Gastrointestinal", desc: "measures peptide hormone stimulating stomach gastric parietal acid secretion" },
    { name: "Pepsinogen I", aliases: ["PG I"], cat: "Gastrointestinal", desc: "measures proenzyme precursor synthesized by mucosal chief cells within stomach corpus" },
    { name: "Pepsinogen II", aliases: ["PG II"], cat: "Gastrointestinal", desc: "measures proenzyme precursor secreted throughout stomach and proximal duodenal glands" },
    { name: "Calcitonin (Serum)", aliases: ["Calcitonin"], cat: "Hormones", desc: "measures peptide hormone synthesized by thyroid parafollicular cells regulating bone resorption" },
  ];

  for (const item of specialSubPanels) {
    if (!nameSet.has(item.name.toLowerCase())) {
      nameSet.add(item.name.toLowerCase());
      result.push({
        name: item.name,
        aliases: item.aliases,
        category: item.cat,
        what_it_measures: item.desc,
        ageSensitive: false,
      });
    }
  }

  // Generate specific discrete tests to ensure count comfortably reaches > 300
  // Panels: Specific Allergen IgE (Pediatric & Adult), Urine 24-hr Excretions, Cerebrospinal Fluid, Stool Routine
  const systematicPanels = [
    { prefix: "24-Hour Urine", items: [
      ["Volume", "measures total liquid volume produced and collected across one full twenty-four hour period"],
      ["Creatinine Clearance", "measures calculated volume of blood plasma cleared completely of creatinine per minute"],
      ["Protein", "measures cumulative protein mass excreted over an entire twenty-four hour diurnal cycle"],
      ["Uric Acid", "measures daily excretion rate of dietary and metabolic purine breakdown end products"],
      ["Calcium", "measures total mass of skeletal and dietary mineral excreted through kidneys in twenty-four hours"],
      ["Phosphorus", "measures twenty-four hour excretion of inorganic mineral governed by parathyroid signaling"],
      ["Sodium", "measures total daily dietary sodium mineral output reflected in twenty-four hour urine"],
      ["Potassium", "measures twenty-four hour urinary output of intracellular electrolyte managed by adrenal signaling"],
      ["Oxalate", "measures daily urinary excretion of organic dicarboxylic acid capable of precipitating with calcium"],
      ["Citrate", "measures urinary inhibitor of mineral crystal aggregation measured over twenty-four hours"],
      ["Magnesium", "measures twenty-four hour urinary excretion of essential enzymatic mineral cation"],
      ["Copper", "measures excreted trace metal cleared through urinary filtration across twenty-four hours"],
      ["Metanephrines", "measures metabolic breakdown products of catecholamine signaling hormones excreted in urine"],
      ["Vanillylmandelic Acid (VMA)", "measures major urinary end product of adrenaline and noradrenaline degradation"],
      ["5-HIAA", "measures primary urinary breakdown product derived from circulating serotonin turnover"],
      ["Cortisol (Free)", "measures unbound bioactive glucocorticoid steroid hormone filtered into urine over twenty-four hours"],
    ]},
    { prefix: "Allergen Specific IgE", items: [
      ["House Dust Mite (D. pteronyssinus)", "measures circulating allergic antibodies reacting against common indoor dust mite proteins"],
      ["House Dust Mite (D. farinae)", "measures specific immune antibodies reacting with storage dust mite components"],
      ["Cockroach", "measures allergic antibodies recognizing airborne household insect particulates"],
      ["Cat Epithelium", "measures specific antibodies reacting with feline salivary and skin proteins"],
      ["Dog Dander", "measures circulating immune antibodies recognizing canine epidermal protein antigens"],
      ["Alternaria alternata", "measures specific allergic antibodies reacting against widespread airborne fungal spores"],
      ["Aspergillus fumigatus", "measures antibodies recognizing environmental mold spores found in soil and vegetation"],
      ["Bermuda Grass Pollen", "measures allergic antibodies reacting with common warm climate grass pollen antigens"],
      ["Timothy Grass Pollen", "measures antibodies recognizing temperate airborne agricultural grass pollen grains"],
      ["Birch Tree Pollen", "measures specific antibodies recognizing early springtime deciduous tree pollen"],
      ["Ragweed Pollen", "measures circulating antibodies recognizing autumn agricultural weed pollen allergens"],
      ["Wheat Food", "measures allergic antibodies reacting with dietary wheat storage proteins"],
      ["Cow Milk", "measures specific antibodies recognizing bovine casein and whey milk proteins"],
      ["Egg White", "measures allergic antibodies reacting with ovalbumin and ovomucoid egg proteins"],
      ["Peanut", "measures circulating antibodies recognizing storage seed proteins found within peanuts"],
      ["Soybean", "measures specific antibodies reacting against legume storage globulin proteins"],
      ["Shrimp", "measures allergic antibodies recognizing crustacean muscle tropomyosin protein"],
      ["Fish (Cod)", "measures circulating antibodies directed against parvalbumin muscle proteins in finned fish"],
    ]},
    { prefix: "Stool Examination", items: [
      ["Consistency", "evaluates physical texture and water content of voided gastrointestinal matter"],
      ["Color", "evaluates visual pigment hue resulting from transformed digestive biliary excretions"],
      ["Occult Blood", "checks for trace microscopic quantities of hemoglobin passing undetected in stool matter"],
      ["Fecal Calprotectin", "measures calcium-binding neutrophil protein indicating active bowel mucosal inflammation"],
      ["Ova and Cysts", "checks for microscopic presence of protozoan cysts or helminthic parasite eggs"],
      ["Pus Cells", "measures white blood cells visible under microscopic evaluation of stool specimen"],
      ["Red Blood Cells", "measures intact erythrocytes detected microscopically in digestive excretions"],
      ["Reducing Substances", "checks for unabsorbed dietary sugars detected chemically in liquid stool samples"],
      ["Helicobacter pylori Stool Antigen", "checks for specific surface bacterial antigen shed in stool during gastric colonization"],
    ]},
    { prefix: "Cerebrospinal Fluid (CSF)", items: [
      ["Appearance", "evaluates visual clarity and optical color of fluid bathing brain and spinal cord"],
      ["Opening Pressure", "measures hydrostatic manometric fluid pressure within subarachnoid space"],
      ["Total Protein", "measures concentration of filtered plasma proteins traversing blood-brain barrier"],
      ["Glucose", "measures circulating sugar diffusing into fluid bathing central nervous structures"],
      ["Chloride", "measures primary anion maintaining electrical neutrality within central spinal fluid"],
      ["Total Cell Count", "measures total microscopic count of cellular elements within clear spinal fluid"],
      ["Differential Count", "measures relative percentage of lymphocytes and neutrophils within spinal fluid"],
      ["Lactate", "measures metabolic byproduct indicating anaerobic cellular respiration in spinal fluid"],
      ["Adenosine Deaminase (ADA)", "measures purine salvage enzyme released during cell-mediated central immune activation"],
      ["Oligoclonal Bands", "checks for discrete immunoglobulin protein bands visualized on electrophoretic separation"],
    ]},
    { prefix: "Pleural Fluid", items: [
      ["Total Protein", "measures protein density differentiating transudative from exudative chest fluid accumulations"],
      ["LDH", "measures intracellular metabolic enzyme differentiating capillary leakage from inflammatory fluid"],
      ["Glucose", "measures sugar concentration reflecting local metabolic consumption in chest fluid"],
      ["Cell Count and Differential", "evaluates microscopic accumulation of white cells within pleural space"],
      ["Adenosine Deaminase (ADA)", "measures purine enzyme elevated during chronic cell-mediated inflammatory fluid collection"],
      ["Amylase", "measures pancreatic or esophageal enzyme present in anomalous chest fluid collections"],
    ]},
    { prefix: "Synovial Fluid", items: [
      ["Clarity and Viscosity", "evaluates physical stringing and transparency of joint lubricating fluid"],
      ["White Blood Cell Count", "measures density of immune cells accumulating within articular joint capsule"],
      ["Crystals (Microscopy)", "checks for microscopic birefringent mineral crystals causing acute joint irritation"],
    ]},
    { prefix: "Therapeutic Drug Monitoring", items: [
      ["Digoxin Level", "measures circulating cardiac glycoside concentration to maintain appropriate therapeutic ranges"],
      ["Lithium Level", "measures monovalent mood-stabilizing cation concentration in circulating serum"],
      ["Phenytoin Level", "measures circulating hydantoin anticonvulsant compound bound to plasma proteins"],
      ["Valproic Acid Level", "measures circulating branched-chain carboxylic acid anticonvulsant concentration"],
      ["Carbamazepine Level", "measures tricyclic anticonvulsant serum levels to ensure effective clinical range"],
      ["Tacrolimus Level", "measures whole blood macrolide calcineurin inhibitor concentration"],
      ["Cyclosporine Level", "measures circulating cyclic polypeptide immunosuppressive concentration"],
      ["Vancomycin Trough", "measures glycopeptide antibiotic trough level immediately prior to scheduled dosing"],
      ["Gentamicin Peak", "measures aminoglycoside antibiotic concentration reached during peak therapeutic distribution"],
      ["Theophylline Level", "measures methylxanthine bronchodilator concentration within circulating plasma"],
      ["Methotrexate Level", "measures antifolate metabolite concentration to guide detoxification timing"],
      ["Phenobarbital Level", "measures circulating barbiturate anticonvulsant concentration"],
    ]},
    { prefix: "Cardiovascular Biomarkers", items: [
      ["MPO (Myeloperoxidase)", "measures leukocyte-derived enzyme released during active vascular inflammation"],
      ["Lp-PLA2", "measures vascular-specific enzyme circulating bound to low density particles"],
      ["Galectin-3", "measures beta-galactoside-binding lectin involved in cardiac fibrotic remodeling"],
      ["ST2 (Soluble ST2)", "measures interleukin receptor fragment released in response to cardiac myocardial strain"],
      ["Copeptin", "measures equimolar surrogate cleavage fragment of antidiuretic hormone release"],
      ["Fibrin Monomer", "measures circulating early soluble fibrin intermediate complexes"],
      ["Endothelin-1", "measures potent endothelium-derived vasoconstrictor peptide regulating vascular tone"],
      ["Oxidized LDL", "measures chemically modified low density lipoprotein particles circulating in plasma"],
    ]},
    { prefix: "Trace Elements", items: [
      ["Selenium Serum", "measures essential trace nutrient component of antioxidant selenoproteins"],
      ["Manganese Serum", "measures essential cofactor for mitochondrial superoxide dismutase"],
      ["Chromium Serum", "measures trace nutrient involved in potentiating cellular insulin receptor signaling"],
      ["Cobalt Serum", "measures trace mineral constituent of circulating cobalamin compounds"],
      ["Nickel Serum", "measures environmental trace metal cleared through urinary pathways"],
      ["Aluminum Serum", "measures light metal toxicant cleared by glomerular filtration"],
    ]},
  ];

  for (const panel of systematicPanels) {
    for (const [subName, desc] of panel.items) {
      const fullName = `${panel.prefix} - ${subName}`;
      if (!nameSet.has(fullName.toLowerCase())) {
        nameSet.add(fullName.toLowerCase());
        result.push({
          name: fullName,
          aliases: [subName, `${panel.prefix} ${subName}`],
          category: panel.prefix,
          what_it_measures: desc,
          ageSensitive: false,
        });
      }
    }
  }

  return result;
}

// Validation function adhering to the 6 locked safety rules
export function validateGlossary(entries: GlossaryEntry[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  for (const entry of entries) {
    // 1. Must NOT contain any digits /\d/
    if (/\d/.test(entry.what_it_measures)) {
      errors.push(`[DIGIT_FOUND] ${entry.name}: "${entry.what_it_measures}" contains numbers`);
    }

    // 2. Max 1 sentence
    const sentences = entry.what_it_measures.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    if (sentences.length > 1) {
      errors.push(`[MULTI_SENTENCE] ${entry.name}: has ${sentences.length} sentences`);
    }

    // 3. Must NOT contain banned medical/prescriptive/diagnostic words
    if (BANNED_MEDICAL_WORDS_REGEX.test(entry.what_it_measures)) {
      const match = entry.what_it_measures.match(BANNED_MEDICAL_WORDS_REGEX);
      errors.push(`[BANNED_WORD] ${entry.name}: contains banned word "${match?.[0]}"`);
    }

    // 4. Must start cleanly
    if (!entry.what_it_measures.startsWith("measures") && !entry.what_it_measures.startsWith("evaluates") && !entry.what_it_measures.startsWith("checks")) {
      errors.push(`[IMPROPER_START] ${entry.name}: should begin with measures/evaluates/checks`);
    }
  }

  return { valid: errors.length === 0, errors };
}

// Main execution when run directly
if (require.main === module || process.argv[1]?.includes("generate-glossary")) {
  const glossary = buildCompleteGlossary();
  console.log(`Generated ${glossary.length} total Indian lab test glossary entries.`);

  const validation = validateGlossary(glossary);
  if (!validation.valid) {
    console.error("Glossary validation failed:");
    for (const err of validation.errors.slice(0, 10)) {
      console.error(" -", err);
    }
    process.exit(1);
  }

  const outPath = path.join(process.cwd(), "data", "test-glossary.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(glossary, null, 2), "utf-8");
  console.log(`Saved validated glossary with ${glossary.length} entries to ${outPath}`);
}
