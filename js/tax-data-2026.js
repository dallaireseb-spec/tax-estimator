/*
 * 2026 tax-year figures. Update this file each year.
 * Sources (fetched Dec 2026):
 *  - Federal + provincial brackets: CRA "Tax rates and income brackets, current year" (2026)
 *  - Federal BPA, Canada employment amount: CRA indexation page (2026)
 *  - CPP / CPP2 / EI: CRA payroll pages (2026)
 *  - Provincial BPAs & credit rates, ON surtax / health premium / tax reduction,
 *    BC tax reduction, Quebec brackets/BPA, QPP: taxtips.ca (secondary; CRA HTML doesn't publish them)
 *  - Re-checked 2026-12-21 against CRA rates page, CRA indexation page, CRA CPP/CPP2/EI pages, CRA T4127 (Jan 2026,
 *    rev. May 2026), gov.bc.ca (Budget 2026: 5.6% lowest rate, $690 tax reduction) and gov.mb.ca (no indexing since 2025).
 *  - 2026-12-21, second check: all 13 provinces' brackets and BPAs vs CRA T4127 July 2026 (mid-year changes) and KPMG's Sept 2026 table;
 *    CCB, CGEB and CWB amounts and thresholds vs CRA indexation page; CCB rates vs CRA; CGEB 5% / 2% rates vs federal Budget 2026;
 *    CWB rates vs CRA Schedule 6 (2025); instalment lines and dates vs CRA; dividend and donation credit rates vs CRA's 2025 federal worksheet,
 *    Schedule 9 and provincial forms 428 (2026 forms not out until early 2027). Quebec dividends 3.42% vs Finances Quebec bulletin 2026-3.
 *  - 2027 changes already announced (for the next yearly update): base CPP 4.75%, ON non-eligible dividends 1.9863%, QC 2.69%, NL BPA 15,495.
 */
window.TAX_DATA = {
  year: 2026,

  federal: {
    brackets: [
      [58523, 0.14], [117045, 0.205], [181440, 0.26], [258482, 0.29], [Infinity, 0.33],
    ],
    creditRate: 0.14, topUpRate: 0.01,                        // top-up credit: CRA federal worksheet 2025, line 34990 (15% less the credit rate)
    bpa: { max: 16452, min: 14829, phaseStart: 181440, phaseEnd: 258482 },
    canadaEmploymentAmount: 1501,
    quebecAbatement: 0.165,
  },

  cpp: {
    ympe: 74600, exemption: 3500, rate: 0.0595, baseRate: 0.0495,
    yampe: 85000, rate2: 0.04,
  },
  qpp: {
    ympe: 74600, exemption: 3500, rate: 0.063, baseRate: 0.053,
    yampe: 85000, rate2: 0.04,
  },
  ei: { maxInsurable: 68900, rate: 0.0163, rateQC: 0.013 },
  qpip: { maxInsurable: 103000, rate: 0.0043, rateSelf: 0.00764, selfDeductible: 0.43736 },   // CRA T4127 2026, table 8.8; self-employed: rqap.gouv.qc.ca

  provinces: {
    NL: { name: "Newfoundland and Labrador", bpa: 13094, creditRate: 0.087,   // raised from 11,188 for 2026 by the April 2026 budget (CRA T4127 July 2026 + gov.nl.ca)
      lowIncome: { basic: 842, spouse: 563, threshold: 24191, thresholdFamily: 40905, rate: 0.16, shared: true },   // NL Reg. 18/26; family threshold = 2025 form x 1.1% indexing
      brackets: [[44678, .087], [89354, .145], [159528, .158], [223340, .178], [285319, .198], [570638, .208], [1141275, .213], [Infinity, .218]] },
    PE: { name: "Prince Edward Island", bpa: 15000, creditRate: 0.095, refund: { volunteer: 1000 },   // form PE428 (2025) and CRA T4127: 9.5% (was 9.65% here until 2026-12-21)
      lowIncome: { basic: 350, spouse: 350, child: 300, age: 250, threshold: 23000, rate: 0.05, shared: true },
      brackets: [[33928, .095], [65820, .1347], [106890, .166], [142520, .1762], [200000, .19], [Infinity, .20]] },
    NS: { name: "Nova Scotia", bpa: 11932, creditRate: 0.0879, refund: { volunteer: 500 },
      seniorCredit: { amount: 1000, under: 24000 },   // NS428 line 98: 65 or older with taxable income under 24,000; not indexed
      lowIncome: { basic: 300, spouse: 300, child: 165, threshold: 15000, rate: 0.05 },
      brackets: [[30995, .0879], [61991, .1495], [97417, .1667], [157124, .175], [Infinity, .21]] },
    NB: { name: "New Brunswick", bpa: 13664, creditRate: 0.094,
      lowIncome: { basic: 818, spouse: 818, threshold: 22358, rate: 0.03, shared: true },   // 2025 form NB428 x 2.0% indexing; official 2026 form due early 2027
      brackets: [[52333, .094], [104666, .14], [193861, .16], [Infinity, .195]] },
    QC: { name: "Quebec", bpa: 18952, creditRate: 0.14,
      workerDeduction: { rate: 0.06, max: 1450 },   // deduction for workers, Finances Quebec 2027 parameters (1,450 -> 1,495)
      // Quebec's own credits, 2026: Finances Quebec parameters, KPMG 2026 table, Universite de Sherbrooke tax guide (read 2026-12-21).
      // age + living alone + retirement income: one total per household, minus 18.75% of family net income (line 275) over the threshold.
      ownCredits: { age: 3986, alone: 2172, retirement: 3541, retirementFactor: 1.25, threshold: 42955, reduceRate: 0.1875, disability: 4208, volunteer: 5515, homeBuyer: 10000,
        medicalRate: 0.20, medicalFloor: 0.03, tuitionRate: 0.08, duesRate: 0.10,
        career: { exclusion: 7655, max: 12755, threshold: 57660, reduceRate: 0.07 },
        // Refundable child care credit: [family income up to, rate]; yearly limit per child. Subsidized (reduced-fee) care doesn't count.
        childcare: { under7: 12525, other: 6305, disabled: 17145,
          rates: [[25305, .78], [44620, .75], [46270, .74], [47935, .73], [49565, .72], [51225, .71], [122290, .70], [Infinity, .67]] } },
      brackets: [[54345, .14], [108680, .19], [132245, .24], [Infinity, .2575]] },
    ON: { name: "Ontario", bpa: 12989, creditRate: 0.0505,
      brackets: [[53891, .0505], [107785, .0915], [150000, .1116], [220000, .1216], [Infinity, .1316]],
      surtax: [[5818, 0.20], [7446, 0.36]],
      taxReductionBasic: 300, taxReductionChild: 554,   // child part: 544 on the 2025 form x 1.9% indexing
      lift: { rate: 0.0505, max: 875, reduceRate: 0.05, single: 32500, family: 65000 } },   // LIFT credit, schedule ON428-A (not indexed)
    MB: { name: "Manitoba", bpa: 15780, creditRate: 0.108,
      refund: { personal: { basic: 195, age: 113, disability: 113, infirm: 62, child: 26, rate: 0.01 } },   // MB479 lines 7 to 19
      brackets: [[47000, .108], [100000, .1275], [Infinity, .174]],   // not indexed since 2025 (CRA T4127 2026 + gov.mb.ca)
      bpaPhaseOut: { start: 200000, end: 400000 },
      familyBenefit: { amount: 2065, disability: 2752, child: 2752, rate: 0.09 } },   // schedule MB428-A
    SK: { name: "Saskatchewan", bpa: 20381, creditRate: 0.105,
      brackets: [[54532, .105], [155805, .125], [Infinity, .145]] },
    AB: { name: "Alberta", bpa: 22769, creditRate: 0.08, topUpRate: 0.02,   // supplemental tax credit: worksheet AB428 (2025), line 61545
      brackets: [[61200, .08], [154259, .10], [185111, .12], [246813, .13], [370220, .14], [Infinity, .15]] },
    BC: { name: "British Columbia", bpa: 13216, creditRate: 0.056,
      refund: { sales: { amount: 75, rate: 0.02, single: 15000, couple: 18000 } },   // BC479 sales tax credit, not indexed
      brackets: [[50363, .056], [100728, .077], [115648, .105], [140430, .1229], [190405, .147], [265545, .168], [Infinity, .205]],
      taxReduction: { max: 690, threshold: 25570, rate: 0.0356 } },
    YT: { name: "Yukon", bpa: 16452, creditRate: 0.064, bpaFollowsFederal: true, employmentAmount: true,   // form YT428 line 58310: Yukon also has the Canada employment amount
      brackets: [[58523, .064], [117045, .09], [181440, .109], [500000, .128], [Infinity, .15]] },
    NT: { name: "Northwest Territories", bpa: 18198, creditRate: 0.059,
      refund: { living: { brackets: [[12000, 0.026], [48000, 0.0125], [Infinity, 0.01]], max: 942, supplement: 350 } },   // NT479 cost of living credit
      payrollTax: 0.02,   // NT and NU: 2% of wages, taken off each pay by the employer, not on the T4
      brackets: [[53003, .059], [106009, .086], [172346, .122], [Infinity, .1405]] },
    NU: { name: "Nunavut", bpa: 19659, creditRate: 0.04,
      refund: { living: { brackets: [[Infinity, 0.02]], max: 1500, parentFrom: 60000, parentRate: 0.02, parentMax: 255.12 } },   // NU479
      payrollTax: 0.02,
      brackets: [[55801, .04], [111602, .07], [181439, .09], [Infinity, .115]] },
  },

  // ---- Pro: credits, dividends, donations, capital gains, FHSA ----
  credits: {
    // CRA indexation page (2026) unless noted
    age: { amount: 9208, threshold: 46432, rate: 0.15 },     // rate derived: 9208 / (107819 - 46432)
    pension: 2000,                                            // taxtips
    disability: 10341,
    childSupplement: [6032, 3533],                            // disabled child under 18: extra amount, shrinks by child care claimed for the child over the second number
    caregiverChild: 2740,                                     // line 30500, each infirm child under 18
    caregiverInfirm: { amount: 8773, threshold: 20601 },      // dependant 18+; reduced $1 per $1 of their net income over threshold
    medicalCap: 2890,                                         // lesser of 3% of net income and this
    homeBuyers: 10000,                                        // taxtips
    volunteer: 6000,                                          // firefighter / search and rescue, taxtips
    adoptionMax: 19972,
    donationFirst: 200,
    donationHighThreshold: 258482,                            // 33% bracket start
  },
  // Provincial amounts, 2026 forms TD1xx (read 2026-12-21): age [amount, income where it starts shrinking], pension, disability,
  // spouse or eligible dependant [amount, their income allowed first], caregiver [amount, dependant's income allowed].
  // spouse null = the basic personal amount minus their income. ON and BC caregiver: 2025 worksheets x indexing.
  // Each province's own medical floor, volunteer firefighter / search and rescue, adoption, young children (under 6, $100 a month) and
  // child care (NL) amounts: 2025 forms 428 and CRA provincial guides, with 2026 indexing where the province indexes them (not MB, NS, PE).
  // PE: the young children amount was repealed from January 1, 2026 (2026 budget; TaxTips, read 2026-12-27).
  // infirm (MB): line 58200, for an infirm adult with a low income: claimed instead of the caregiver amount when it opens the family benefit.
  // refund / seniorCredit above: 2025 forms 479 and NS428, PE428 line 98 (read 2026-12-27). RECHECK with the 2026 forms.
  // Volunteer amounts doubled to 6,000 for 2026 in BC, SK and NL (2026 budgets). BC: exact 2026 figures from gov.bc.ca.
  // childSupplement: 2025 worksheets 428 (line 58480) x each province's 2026 disability-amount indexing (AB, BC, NL match their caregiver amounts); none in Quebec.
  provincialCredits: {
    ON: { age: [6342, 47210], pension: 1796, disability: 10494, childSupplement: [6121, 3585], spouse: [11029, 1103], caregiver: [6122, 20945], medicalCap: 2940, adoption: 15846 },
    BC: { age: [5927, 44119], pension: 1000, disability: 9913, childSupplement: [5784, 3357], spouse: [11317, 1132], caregiver: [5784, 19572], tuition: true, medicalCap: 2748, volunteer: 6000, adoption: 19972 },
    AB: { age: [6345, 47234], pension: 1753, disability: 17563, childSupplement: [13180, 3594], spouse: null, caregiver: [13180, 20956], medicalCap: 2942, adoption: 19741 },
    SK: { age: [5901, 43927], senior: 2569, pension: 1000, disability: 14266, childSupplement: [14266, 3343], spouse: [20381, 2038], caregiver: [14266, 19490], child: 8358, homeBuyer: 15000, medicalCap: 2735, volunteer: 6000 },
    MB: { age: [3728, 27749], pension: 1000, disability: 6180, childSupplement: [3605, 2112], spouse: [9134, 0], caregiver: [3605, 12312], infirm: [3605, 5115], tuition: true, medicalCap: 1728, volunteer: 6000, adoption: 10000 },
    NB: { age: [6158, 45844], pension: 1000, disability: 10210, childSupplement: [5956, 3488], spouse: [10709, 1072], caregiver: [5957, 20340], tuition: true, medicalCap: 2854, volunteer: 5000 },
    NS: { age: [5826, 30828], pension: 1173, disability: 7341, childSupplement: [3449, 2346], spouse: [11932, 888], caregiver: [4898, 13677], tuition: true, medicalCap: 1637, youngChild: 1200 },
    PE: { age: [6510, 36600], pension: 1000, disability: 6890, childSupplement: [4019, 2354], spouse: [12740, 1274], caregiver: [2446, 11953], tuition: true, medicalCap: 1678 },
    NL: { age: [7142, 39138], pension: 1000, disability: 7549, childSupplement: [3553, 3020], spouse: [9142, 915], caregiver: [3553, 17364], tuition: true, medicalCap: 2437, volunteer: 6000, adoption: 15099, childcare: true },
    NT: { age: [8902, 46432], pension: 1000, disability: 14758, childSupplement: [6032, 3533], spouse: null, caregiver: [6032, 20601], tuition: true, medicalCap: 2890 },
    NU: { age: [12550, 46432], pension: 2000, disability: 16733, childSupplement: [6032, 3533], spouse: null, caregiver: [6032, 20601], tuition: true, medicalCap: 2890, youngChild: 1200, volunteerCredit: 736 },
    YT: { age: [9208, 46432], pension: 2000, disability: 10341, childSupplement: [6032, 3533], spouse: null, caregiver: [8773, 20601], tuition: true, medicalCap: 2890, adoption: 19972 },
  },
  // Benefits paid back through the return (line 23500): CRA indexation page 2026
  repay: { oasStart: 95323, oasRate: 0.15, eiStart: 86125, eiRate: 0.30 },
  // Refundable medical expense supplement: CRA indexation page 2026; rates from the 2025 federal worksheet, line 45200
  medicalSupplement: { max: 1534, minWork: 4478, threshold: 33960, rate: 0.25, reduceRate: 0.05 },
  capitalGainsInclusion: 0.5,                                 // confirmed: two-thirds increase cancelled March 2025
  fhsaAnnual: 8000,
  dividends: {
    eligibleGrossUp: 0.38, nonEligibleGrossUp: 0.15,
    // % of grossed-up dividend (taxtips, 2026)
    federal: { eligible: 0.150198, nonEligible: 0.090301 },
    provincial: {
      AB: [0.0812, 0.0218], BC: [0.12, 0.0196], MB: [0.08, 0.007835], NB: [0.14, 0.0275],
      NL: [0.063, 0.032], NS: [0.0885, 0.015], NT: [0.115, 0.06], NU: [0.0551, 0.0261],
      ON: [0.10, 0.029863], PE: [0.105, 0.013], QC: [0.117, 0.0342], SK: [0.11, 0.02519],
      YT: [0.1202, 0.0067],
    },
  },
  // Provincial donation credit: [rate on first $200, rate above $200]. All 13 checked vs TaxTips 2026 table (rev. 2026-11-20).
  // Donations over $200 out of taxable income above [threshold]: higher rate (gov.bc.ca; Quebec).
  donationTop: { BC: [265545, 0.205], QC: [132245, 0.2575] },
  provincialDonations: {
    AB: [0.60, 0.21], BC: [0.056, 0.168], MB: [0.108, 0.174], NB: [0.094, 0.1795], NL: [0.087, 0.218], NS: [0.0879, 0.21],
    NT: [0.059, 0.1405], NU: [0.04, 0.115], ON: [0.0505, 0.1116], PE: [0.095, 0.20], QC: [0.20, 0.24], SK: [0.105, 0.145],
    YT: [0.064, 0.128],
  },

  // ---- Benefits paid July 2027 – June 2028, based on 2026 income (CRA indexation page, 2027 column) ----
  ccb: {
    disability: 3570,                          // Child Disability Benefit, per child; shrinks over threshold2 at rate2 for 1 or 2+ disabled children
    under6: 8369, age6to17: 7062, threshold1: 39231, threshold2: 85001,
    rate1: [0.07, 0.135, 0.19, 0.23],          // 1, 2, 3, 4+ children (matches CRA base phase-out amounts)
    rate2: [0.032, 0.057, 0.08, 0.095],        // unchanged since 2016; base amounts match CRA 2027 column
    base2: [3204, 6179, 8696, 10527],
  },
  // Canada Groceries and Essentials Benefit (formerly GST/HST credit), incl. the 25% increase
  cgeb: { adult: 457, child: 240, singleSupplement: 240, supplementBase: 11865, supplementRate: 0.02,
    threshold: 47639, reductionRate: 0.05 },   // thresholds match CRA 2027 column; 2% / 5% rates are in the Act
  // Canada Workers Benefit, tax year 2026 (CRA indexation page, 2026 column)
  cwb: { floor: 3000, phaseInRate: 0.27, maxSingle: 1665, maxFamily: 2869,
    thresholdSingle: 27392, thresholdFamily: 31251, phaseOutRate: 0.15,
    // Disability supplement, for a worker approved for the Disability Tax Credit (Schedule 6, step 3)
    supplement: { floor: 1150, rate: 0.27, max: 860, thresholdSingle: 38495, thresholdFamily: 50377, phaseOutRate: 0.15 },
    secondEarner: 16714,   // couples: up to this much of the lower earner's working income is left out of family income
    // These three have their own version. Rates: CRA Schedule 6 (2025). 2026 dollar amounts aren't published yet: 2025 amounts
    // plus indexation (AB, NU 2.0% as the CRA does each year; QC 2.05%). Replace when the 2026 Schedule 6 is out.
    special: {
      AB: { floor: 2760, phaseInRate: 0.21, maxSingle: 1785, maxFamily: 2671, thresholdSingle: 26682, thresholdFamily: 33427, phaseOutRate: 0.15,
        supplement: { floor: 910, rate: 0.26, max: 860, thresholdSingle: 38583, thresholdFamily: 51237, phaseOutRate: 0.15 } },
      NU: { floor: 6000, phaseInRate: 0.14, maxSingle: 1653, maxFamily: 2484, thresholdSingle: 27369, thresholdFamily: 37666, phaseOutRate: 0.04, phaseOutRateFamily: 0.08,
        supplement: { floor: 4800, rate: 0.26, max: 955, thresholdSingle: 68704, thresholdFamily: 68712, phaseOutRate: 0.12 } },
      QC: {
        single: { floor: 2400, phaseInRate: 0.373, max: 3890, threshold: 14461, phaseOutRate: 0.20, supplement: { floor: 1200, rate: 0.4, max: 869, threshold: 33912, phaseOutRate: 0.2 } },
        couple: { floor: 3600, phaseInRate: 0.373, max: 6065, threshold: 22234, phaseOutRate: 0.20, supplement: { floor: 1200, rate: 0.2, max: 869, threshold: 52560, phaseOutRate: 0.2 } },
        singleParent: { floor: 2400, phaseInRate: 0.20, max: 2086, threshold: 14636, phaseOutRate: 0.20, supplement: { floor: 1200, rate: 0.4, max: 869, threshold: 25065, phaseOutRate: 0.2 } },
        coupleKids: { floor: 3600, phaseInRate: 0.239, max: 3886, threshold: 22459, phaseOutRate: 0.20, supplement: { floor: 1200, rate: 0.2, max: 869, threshold: 41890, phaseOutRate: 0.2 } },
      },
    } }, // amounts match CRA 2026 column
  instalments: { threshold: 3000, thresholdQC: 1800, dueDates: ["March 15", "June 15", "September 15", "December 15"] }, // CRA rules: owing > $3,000 ($1,800 QC) this year and one of the 2 before

  // Ontario Health Premium (unchanged since 2005): [from, to, base, rate on excess over `from`, cap]
  ontarioHealthPremium: [
    [20000, 25000, 0, 0.06, 300],
    [36000, 38500, 300, 0.06, 450],
    [48000, 48600, 450, 0.25, 600],
    [72000, 72600, 600, 0.25, 750],
    [200000, 200600, 750, 0.25, 900],
  ],
};
