/*
 * 2027 tax-year figures for the free estimate. Load after tax-data-2026.js: anything not listed here is carried over from 2026.
 * Sources (fetched 2026-12-21):
 *  - CRA T4127, 124th edition, effective January 1, 2027 (tables 8.1 to 8.21): brackets and basic amounts for everyone but Quebec,
 *    CPP / QPP / EI / QPIP, Ontario surtax and tax reduction, BC tax reduction
 *  - CRA indexation page, 2027 column: federal basic amount, Canada employment amount, credits
 *  - Finances Quebec, "Parameters of the Personal Income Tax System for 2027" (December 2026): Quebec brackets and basic amount
 *  - Provincial claim forms TD1xx and worksheets TD1xx-WS for 2027 (all but Alberta): provincial credit amounts
 * Still to come: TD1AB 2027, benefits based on 2027 income, 2027 dividend and donation rates, spring 2027 provincial budgets. Pro stays on 2026.
 */
(function () {
  "use strict";
  const A = window.TAX_DATA;   // 2026
  const P = A.provinces, C = A.provincialCredits;
  window.TAX_DATA_2027 = {
    ...A,
    year: 2027,
    federal: {
      ...A.federal,
      brackets: [[60044, 0.14], [120088, 0.205], [186157, 0.26], [265203, 0.29], [Infinity, 0.33]],
      bpa: { max: 16879, min: 15214, phaseStart: 186157, phaseEnd: 265203 },
      canadaEmploymentAmount: 1540,
    },
    cpp: { ympe: 76700, exemption: 3500, rate: 0.0575, baseRate: 0.0475, yampe: 87400, rate2: 0.04 },   // base rate cut from 4.95% on Jan 1, 2027
    qpp: { ympe: 76700, exemption: 3500, rate: 0.063, baseRate: 0.053, yampe: 87400, rate2: 0.04 },
    ei: { maxInsurable: 70800, rate: 0.0164, rateQC: 0.0129 },
    qpip: { maxInsurable: 106000, rate: 0.0043, rateSelf: 0.00764, selfDeductible: 0.43736 },
    provinces: {
      NL: { ...P.NL, bpa: 15495,
        brackets: [[46152, .087], [92303, .145], [164792, .158], [230710, .178], [294734, .198], [589469, .208], [1178938, .213], [Infinity, .218]] },
      PE: { ...P.PE },                                                                                 // not indexed
      NS: { ...P.NS, bpa: 12350, brackets: [[32080, .0879], [64160, .1495], [100827, .1667], [162624, .175], [Infinity, .21]] },
      NB: { ...P.NB, bpa: 14019, brackets: [[53693, .094], [107388, .14], [198902, .16], [Infinity, .195]] },
      QC: { ...P.QC, bpa: 19549, workerDeduction: { rate: 0.06, max: 1495 }, brackets: [[56055, .14], [112105, .19], [136410, .24], [Infinity, .2575]],
        ownCredits: { ...P.QC.ownCredits, age: 4112, alone: 2240, retirement: 3653, threshold: 44310, disability: 4341, volunteer: 5689,
          // Finances Quebec, Parameters 2027 (December 2026), tables 3 and 5
          career: { exclusion: 7895, max: 13155, threshold: 59475, reduceRate: 0.07 },
          childcare: { under7: 12920, other: 6505, disabled: 17685,
            rates: [[26100, .78], [46025, .75], [47730, .74], [49445, .73], [51125, .72], [52840, .71], [126140, .70], [Infinity, .67]] } } },
      ON: { ...P.ON, bpa: 13261, brackets: [[55023, .0505], [110049, .0915], [150000, .1116], [220000, .1216], [Infinity, .1316]],
        surtax: [[5940, 0.20], [7603, 0.36]], taxReductionBasic: 306, taxReductionChild: 566 },
      MB: { ...P.MB },                                                                                 // not indexed since 2025
      SK: { ...P.SK, bpa: 21411, brackets: [[55950, .105], [159856, .125], [Infinity, .145]] },
      AB: { ...P.AB, bpa: 23225, brackets: [[62424, .08], [157344, .10], [188813, .12], [251750, .13], [377625, .14], [Infinity, .15]] },
      BC: { ...P.BC },                                                                                 // indexing paused 2027 to 2030
      YT: { ...P.YT, bpa: 16879, brackets: [[60044, .064], [120088, .09], [186157, .109], [500000, .128], [Infinity, .15]] },
      NT: { ...P.NT, bpa: 18672, brackets: [[54381, .059], [108765, .086], [176827, .122], [Infinity, .1405]] },
      NU: { ...P.NU, bpa: 20170, brackets: [[57252, .04], [114503, .07], [186156, .09], [Infinity, .115]] },
    },
    medicalSupplement: { ...A.medicalSupplement, max: 1574, minWork: 4595, threshold: 34843 },
    donationTop: { ...A.donationTop, QC: [136410, 0.2575] },
    credits: { ...A.credits,
      age: { amount: 9448, threshold: 47639, rate: 0.15 }, disability: 10610, childSupplement: [6189, 3625], caregiverChild: 2812,
      caregiverInfirm: { amount: 9001, threshold: 21136 }, medicalCap: 2966, adoptionMax: 20491, donationHighThreshold: 265203 },
    // Read from TD1xx / TD1xx-WS 2027 (2026-12-21). Not on those forms, so 2026 x the province's indexing: childSupplement, medicalCap, adoption
    // (ON 2.1%, SK / NB 2.6%, NL 3.3%, YT / NT / NU = the federal amounts; BC, MB, NS, PE unchanged). AB: every amount is 2026 x 2.0%, its form isn't out yet.
    provincialCredits: {
      ...C,
      ON: { ...C.ON, age: [6475, 48202], pension: 1834, disability: 10714, childSupplement: [6250, 3660], spouse: [11261, 1126], caregiver: [6251, 21384], medicalCap: 3002, adoption: 16179 },
      AB: { ...C.AB, age: [6472, 48179], pension: 1788, disability: 17914, childSupplement: [13444, 3666], caregiver: [13444, 21375], medicalCap: 3001, adoption: 20136 },
      SK: { ...C.SK, age: [6054, 45069], senior: 3136, disability: 14637, childSupplement: [14637, 3430], spouse: [21411, 2141], caregiver: [14637, 19997], child: 9075, medicalCap: 2806 },
      NB: { ...C.NB, age: [6318, 47035], disability: 10476, childSupplement: [6111, 3579], spouse: [10988, 1099], caregiver: [6111, 20869], medicalCap: 2928 },
      NS: { ...C.NS, age: [6030, 30828], spouse: [12350, 919] },
      NL: { ...C.NL, age: [7378, 40429], disability: 7799, childSupplement: [3670, 3120], spouse: [9444, 945], caregiver: [3670, 17937], medicalCap: 2517, adoption: 15597 },
      NT: { ...C.NT, age: [9133, 47639], disability: 15142, childSupplement: [6189, 3625], caregiver: [6189, 21136], medicalCap: 2966 },
      NU: { ...C.NU, age: [12876, 47639], disability: 17168, childSupplement: [6189, 3625], caregiver: [6189, 21136], medicalCap: 2966 },
      YT: { ...C.YT, age: [9448, 47639], disability: 10610, childSupplement: [6189, 3625], caregiver: [9001, 21136], medicalCap: 2966, adoption: 20491 },
    },
    repay: { ...A.repay, oasStart: 97801, eiStart: 88500 },   // OAS: CRA indexation page; EI: 1.25 x 70,800 maximum insurable earnings
    // Not published yet: better missing than last year's numbers under a 2027 label. The standard Workers Benefit amounts are out, but
    // Budget 2026 proposes a bigger one from 2027 (Build Canada Workers Benefit: first $500, up to 1,859 / 3,143): wait for the law.
    ccb: null, cgeb: null, cwb: null,
  };
})();
