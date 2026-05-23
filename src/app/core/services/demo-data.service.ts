import { Injectable } from '@angular/core';
import { Observable, from, of } from 'rxjs';
import { TransactionService } from './transaction.service';
import { DocumentService } from './document.service';
import { Transaction } from '../models/transaction.model';
import { Document, ExtractedData, LineItem } from '../models/document.model';

const DEMO_TAG = '__demo__';

function uid(): string {
  return 'demo_' + Math.random().toString(36).substr(2, 9);
}

function logId(): string {
  return 'log_' + Math.random().toString(36).substr(2, 9);
}

function makeTxn(
  type: 'expense' | 'income',
  category: string,
  subCategory: string,
  amount: number,
  currency: string,
  date: string,
  vendor: string,
  referenceNo: string,
  taxAmount: number,
  description: string
): Transaction {
  return {
    id: uid(),
    type,
    category,
    subCategory,
    amount,
    currency,
    date,
    vendor,
    referenceNo,
    taxAmount,
    description,
    source: 'manual',
    status: 'confirmed',
    tags: [DEMO_TAG],
    createdAt: new Date().toISOString(),
    auditLogs: [{
      id: logId(),
      timestamp: new Date().toISOString(),
      action: 'Demo data entry',
      notes: `${type} of ${amount} ${currency} — ${category}`
    }]
  };
}

// ── 6 months of realistic business transactions ────────────────────────────────
// Dec 2024 → May 2025
function buildDemoTransactions(): Transaction[] {
  return [

    // ══════════════════════════════════════════════════
    // DECEMBER 2024
    // ══════════════════════════════════════════════════

    // EXPENSES
    makeTxn('expense','Rent & Utilities','Office Rent',    2800,'USD','2024-12-01','City Business Center',    'INV-DEC-001', 0,   'Monthly office rent — December'),
    makeTxn('expense','Rent & Utilities','Electricity',     310,'USD','2024-12-03','National Power Co.',       'ELEC-DEC-24', 0,   'Electricity bill December'),
    makeTxn('expense','Rent & Utilities','Internet',        149,'USD','2024-12-03','FiberLink ISP',             'ISP-DEC-24',  0,   'Fiber internet — December'),
    makeTxn('expense','Salaries','Full-time',             5500,'USD','2024-12-28','Payroll — Ahmed Saleh',     'SAL-DEC-001', 0,   'Monthly salary — Senior Developer'),
    makeTxn('expense','Salaries','Full-time',             4800,'USD','2024-12-28','Payroll — Sara Mahmoud',    'SAL-DEC-002', 0,   'Monthly salary — Project Manager'),
    makeTxn('expense','Salaries','Full-time',             4200,'USD','2024-12-28','Payroll — Omar Khaled',     'SAL-DEC-003', 0,   'Monthly salary — Sales Executive'),
    makeTxn('expense','Salaries','Part-time',             1800,'USD','2024-12-28','Payroll — Lena Hassan',     'SAL-DEC-004', 0,   'Part-time designer salary'),
    makeTxn('expense','Marketing','Social Media',         1200,'USD','2024-12-10','Meta Ads',                  'MKT-DEC-001', 192, 'Facebook & Instagram campaign Q4'),
    makeTxn('expense','Marketing','Advertising',           800,'USD','2024-12-15','Google Ads',                'MKT-DEC-002', 128, 'Google search ads — December'),
    makeTxn('expense','Technology','Software Subscriptions',340,'USD','2024-12-01','Amazon Web Services',      'AWS-DEC-24',  54,  'Cloud infrastructure — December'),
    makeTxn('expense','Technology','Software Subscriptions', 54,'USD','2024-12-01','Adobe Creative Cloud',     'ADOBE-DEC',   0,   'Creative suite license'),
    makeTxn('expense','Technology','Software Subscriptions', 29,'USD','2024-12-01','Slack',                    'SLACK-DEC',   0,   'Team communication — December'),
    makeTxn('expense','Office Supplies','Stationery',      220,'USD','2024-12-08','Office Depot',              'OFC-DEC-001', 35,  'Stationery and paper supplies'),
    makeTxn('expense','Finance & Banking','Bank Fees',     180,'USD','2024-12-31','National Bank',             'BNK-DEC-24',  0,   'Monthly banking fees and wire transfers'),
    makeTxn('expense','Travel','Flights',                 1450,'USD','2024-12-05','Emirates Airlines',         'TRV-DEC-001', 0,   'Business trip to Dubai — CEO & PM'),
    makeTxn('expense','Travel','Hotels',                   620,'USD','2024-12-06','Marriott Dubai',            'TRV-DEC-002', 99,  'Hotel — 2 nights Dubai conference'),

    // INCOME
    makeTxn('income','Product Sales','Retail',            9800,'USD','2024-12-12','Gulf Tech Solutions',       'SLS-DEC-001', 0,  'Software licenses — retail batch'),
    makeTxn('income','Product Sales','Online',            4200,'USD','2024-12-20','Online Store',              'SLS-DEC-002', 0,  'E-commerce sales — December'),
    makeTxn('income','Service Revenue','Support',         3200,'USD','2024-12-15','Al Noor Group',             'SRV-DEC-001', 0,  'Annual support contract — Q4 installment'),
    makeTxn('income','Service Revenue','Maintenance',     2400,'USD','2024-12-22','Sama Trading Co.',          'SRV-DEC-002', 0,  'System maintenance contract'),
    makeTxn('income','Consulting Fees','Advisory',        4500,'USD','2024-12-18','Al Fardan Holdings',        'CNS-DEC-001', 0,  'Digital transformation advisory — December'),

    // ══════════════════════════════════════════════════
    // JANUARY 2025
    // ══════════════════════════════════════════════════

    makeTxn('expense','Rent & Utilities','Office Rent',    2800,'USD','2025-01-01','City Business Center',     'INV-JAN-001', 0,   'Monthly office rent — January'),
    makeTxn('expense','Rent & Utilities','Electricity',     295,'USD','2025-01-03','National Power Co.',        'ELEC-JAN-25', 0,   'Electricity bill January'),
    makeTxn('expense','Rent & Utilities','Internet',        149,'USD','2025-01-03','FiberLink ISP',              'ISP-JAN-25',  0,   'Fiber internet — January'),
    makeTxn('expense','Rent & Utilities','Water',            85,'USD','2025-01-05','City Water Authority',       'WTR-JAN-25',  0,   'Water bill January'),
    makeTxn('expense','Salaries','Full-time',             5500,'USD','2025-01-28','Payroll — Ahmed Saleh',      'SAL-JAN-001', 0,   'Monthly salary — Senior Developer'),
    makeTxn('expense','Salaries','Full-time',             4800,'USD','2025-01-28','Payroll — Sara Mahmoud',     'SAL-JAN-002', 0,   'Monthly salary — Project Manager'),
    makeTxn('expense','Salaries','Full-time',             4200,'USD','2025-01-28','Payroll — Omar Khaled',      'SAL-JAN-003', 0,   'Monthly salary — Sales Executive'),
    makeTxn('expense','Salaries','Part-time',             1800,'USD','2025-01-28','Payroll — Lena Hassan',      'SAL-JAN-004', 0,   'Part-time designer salary'),
    makeTxn('expense','Marketing','Social Media',          950,'USD','2025-01-10','Meta Ads',                   'MKT-JAN-001', 152, 'Social media campaigns — January'),
    makeTxn('expense','Marketing','Events',               2200,'USD','2025-01-20','Grand Hyatt Events',         'MKT-JAN-002', 352, 'Product launch event venue'),
    makeTxn('expense','Technology','Software Subscriptions',360,'USD','2025-01-01','Amazon Web Services',       'AWS-JAN-25',  58,  'Cloud infrastructure — January'),
    makeTxn('expense','Technology','Hardware',            1800,'USD','2025-01-15','Dell Technologies',          'HW-JAN-001',  288, '2× developer workstations'),
    makeTxn('expense','Office Supplies','Equipment',       350,'USD','2025-01-12','Jumbo Electronics',          'OFC-JAN-001', 56,  'Office printer cartridges and cables'),
    makeTxn('expense','Finance & Banking','Tax Payments', 3200,'USD','2025-01-15','Tax Authority',              'TAX-JAN-25',  0,   'Q4 2024 tax payment'),
    makeTxn('expense','Finance & Banking','Bank Fees',     175,'USD','2025-01-31','National Bank',              'BNK-JAN-25',  0,   'Monthly banking fees'),

    makeTxn('income','Product Sales','Wholesale',        14500,'USD','2025-01-08','Horizon Distribution LLC',   'SLS-JAN-001', 0,  'Wholesale software batch — Q1 order'),
    makeTxn('income','Product Sales','Online',            5800,'USD','2025-01-25','Online Store',               'SLS-JAN-002', 0,  'E-commerce sales — January'),
    makeTxn('income','Service Revenue','Consulting',      6500,'USD','2025-01-14','Majid Al Futtaim',           'SRV-JAN-001', 0,  'Implementation consulting — Phase 1'),
    makeTxn('income','Service Revenue','Support',         3200,'USD','2025-01-18','Al Noor Group',              'SRV-JAN-002', 0,  'Support contract — January'),
    makeTxn('income','Consulting Fees','Retainer',        5000,'USD','2025-01-01','Al Fardan Holdings',         'CNS-JAN-001', 0,  'Monthly retainer — advisory services'),
    makeTxn('income','Commission','Sales Commission',     1200,'USD','2025-01-30','Partner Network',            'COM-JAN-001', 0,  'Q4 sales commission payout'),

    // ══════════════════════════════════════════════════
    // FEBRUARY 2025
    // ══════════════════════════════════════════════════

    makeTxn('expense','Rent & Utilities','Office Rent',    2800,'USD','2025-02-01','City Business Center',     'INV-FEB-001', 0,   'Monthly office rent — February'),
    makeTxn('expense','Rent & Utilities','Electricity',     270,'USD','2025-02-03','National Power Co.',        'ELEC-FEB-25', 0,   'Electricity bill February'),
    makeTxn('expense','Rent & Utilities','Internet',        149,'USD','2025-02-03','FiberLink ISP',              'ISP-FEB-25',  0,   'Fiber internet — February'),
    makeTxn('expense','Salaries','Full-time',             5500,'USD','2025-02-26','Payroll — Ahmed Saleh',      'SAL-FEB-001', 0,   'Monthly salary — Senior Developer'),
    makeTxn('expense','Salaries','Full-time',             4800,'USD','2025-02-26','Payroll — Sara Mahmoud',     'SAL-FEB-002', 0,   'Monthly salary — Project Manager'),
    makeTxn('expense','Salaries','Full-time',             4200,'USD','2025-02-26','Payroll — Omar Khaled',      'SAL-FEB-003', 0,   'Monthly salary — Sales Executive'),
    makeTxn('expense','Salaries','Freelancers',           2500,'USD','2025-02-20','ProDesign Agency',           'SAL-FEB-005', 0,   'Freelance UI/UX design — website redesign'),
    makeTxn('expense','Marketing','Print',                 450,'USD','2025-02-14','PrintPro Solutions',         'MKT-FEB-001', 72,  'Brochures and business cards'),
    makeTxn('expense','Technology','Cloud Services',       420,'USD','2025-02-01','Amazon Web Services',        'AWS-FEB-25',  67,  'Cloud infrastructure — February'),
    makeTxn('expense','Office Supplies','Furniture',      1200,'USD','2025-02-10','IKEA Business',              'OFC-FEB-001', 192, 'New meeting room chairs and table'),
    makeTxn('expense','Maintenance','Repairs',             380,'USD','2025-02-18','TechFix Services',           'MNT-FEB-001', 61,  'AC unit repair — server room'),
    makeTxn('expense','Finance & Banking','Bank Fees',     175,'USD','2025-02-28','National Bank',              'BNK-FEB-25',  0,   'Monthly banking fees'),

    makeTxn('income','Product Sales','Retail',           11200,'USD','2025-02-10','Gulf Tech Solutions',        'SLS-FEB-001', 0,  'Software licenses — Q1 retail'),
    makeTxn('income','Product Sales','Online',            6100,'USD','2025-02-22','Online Store',               'SLS-FEB-002', 0,  'E-commerce sales — February'),
    makeTxn('income','Service Revenue','Training',        4800,'USD','2025-02-05','Emirates Banking Group',     'SRV-FEB-001', 0,  'Staff training workshop — 2 days'),
    makeTxn('income','Service Revenue','Support',         3200,'USD','2025-02-15','Al Noor Group',              'SRV-FEB-002', 0,  'Support contract — February'),
    makeTxn('income','Consulting Fees','Retainer',        5000,'USD','2025-02-01','Al Fardan Holdings',         'CNS-FEB-001', 0,  'Monthly retainer — advisory services'),

    // ══════════════════════════════════════════════════
    // MARCH 2025
    // ══════════════════════════════════════════════════

    makeTxn('expense','Rent & Utilities','Office Rent',    2800,'USD','2025-03-01','City Business Center',     'INV-MAR-001', 0,   'Monthly office rent — March'),
    makeTxn('expense','Rent & Utilities','Electricity',     330,'USD','2025-03-03','National Power Co.',        'ELEC-MAR-25', 0,   'Electricity bill March'),
    makeTxn('expense','Rent & Utilities','Internet',        149,'USD','2025-03-03','FiberLink ISP',              'ISP-MAR-25',  0,   'Fiber internet — March'),
    makeTxn('expense','Salaries','Full-time',             5500,'USD','2025-03-28','Payroll — Ahmed Saleh',      'SAL-MAR-001', 0,   'Monthly salary — Senior Developer'),
    makeTxn('expense','Salaries','Full-time',             4800,'USD','2025-03-28','Payroll — Sara Mahmoud',     'SAL-MAR-002', 0,   'Monthly salary — Project Manager'),
    makeTxn('expense','Salaries','Full-time',             4200,'USD','2025-03-28','Payroll — Omar Khaled',      'SAL-MAR-003', 0,   'Monthly salary — Sales Executive'),
    makeTxn('expense','Salaries','Part-time',             1800,'USD','2025-03-28','Payroll — Lena Hassan',      'SAL-MAR-004', 0,   'Part-time designer salary'),
    makeTxn('expense','Marketing','Social Media',         1500,'USD','2025-03-10','Meta Ads',                   'MKT-MAR-001', 240, 'Q1 end social media push'),
    makeTxn('expense','Marketing','Advertising',          1100,'USD','2025-03-15','Google Ads',                 'MKT-MAR-002', 176, 'Google Ads — March campaign'),
    makeTxn('expense','Technology','Software Subscriptions',380,'USD','2025-03-01','Amazon Web Services',       'AWS-MAR-25',  61,  'Cloud infrastructure — March'),
    makeTxn('expense','Technology','Software Subscriptions', 99,'USD','2025-03-01','GitHub Enterprise',         'GH-MAR-25',   0,   'GitHub team license'),
    makeTxn('expense','Travel','Flights',                 2100,'USD','2025-03-12','Qatar Airways',              'TRV-MAR-001', 0,   'Team trip to Riyadh — 3 staff'),
    makeTxn('expense','Travel','Hotels',                   980,'USD','2025-03-13','Four Seasons Riyadh',        'TRV-MAR-002', 157, 'Hotel — 3 nights Riyadh'),
    makeTxn('expense','Travel','Meals',                    340,'USD','2025-03-13','Various restaurants',        'TRV-MAR-003', 0,   'Team meals — Riyadh trip'),
    makeTxn('expense','Finance & Banking','Bank Fees',     175,'USD','2025-03-31','National Bank',              'BNK-MAR-25',  0,   'Monthly banking fees'),
    makeTxn('expense','Finance & Banking','Interest',      420,'USD','2025-03-31','National Bank',              'INT-MAR-25',  0,   'Equipment loan interest — March'),

    makeTxn('income','Product Sales','Wholesale',        18500,'USD','2025-03-05','Horizon Distribution LLC',   'SLS-MAR-001', 0,  'Q1 bulk order — enterprise licenses'),
    makeTxn('income','Product Sales','Online',            7200,'USD','2025-03-25','Online Store',               'SLS-MAR-002', 0,  'E-commerce sales — March'),
    makeTxn('income','Product Sales','Retail',            5400,'USD','2025-03-18','Gulf Tech Solutions',        'SLS-MAR-003', 0,  'Retail software batch'),
    makeTxn('income','Service Revenue','Consulting',      9800,'USD','2025-03-10','Majid Al Futtaim',           'SRV-MAR-001', 0,  'Implementation consulting — Phase 2'),
    makeTxn('income','Service Revenue','Support',         3200,'USD','2025-03-15','Al Noor Group',              'SRV-MAR-002', 0,  'Support contract — March'),
    makeTxn('income','Consulting Fees','Retainer',        5000,'USD','2025-03-01','Al Fardan Holdings',         'CNS-MAR-001', 0,  'Monthly retainer — advisory services'),
    makeTxn('income','Commission','Referral',             2800,'USD','2025-03-28','Partner Network',            'COM-MAR-001', 0,  'Partner referral commission — Q1'),

    // ══════════════════════════════════════════════════
    // APRIL 2025
    // ══════════════════════════════════════════════════

    makeTxn('expense','Rent & Utilities','Office Rent',    2800,'USD','2025-04-01','City Business Center',     'INV-APR-001', 0,   'Monthly office rent — April'),
    makeTxn('expense','Rent & Utilities','Electricity',     355,'USD','2025-04-03','National Power Co.',        'ELEC-APR-25', 0,   'Electricity bill April'),
    makeTxn('expense','Rent & Utilities','Internet',        149,'USD','2025-04-03','FiberLink ISP',              'ISP-APR-25',  0,   'Fiber internet — April'),
    makeTxn('expense','Salaries','Full-time',             5500,'USD','2025-04-28','Payroll — Ahmed Saleh',      'SAL-APR-001', 0,   'Monthly salary — Senior Developer'),
    makeTxn('expense','Salaries','Full-time',             4800,'USD','2025-04-28','Payroll — Sara Mahmoud',     'SAL-APR-002', 0,   'Monthly salary — Project Manager'),
    makeTxn('expense','Salaries','Full-time',             4500,'USD','2025-04-28','Payroll — Omar Khaled',      'SAL-APR-003', 0,   'Monthly salary — Sales Executive (raise)'),
    makeTxn('expense','Salaries','Full-time',             3800,'USD','2025-04-28','Payroll — Rania Nasser',     'SAL-APR-005', 0,   'New hire — Backend Developer'),
    makeTxn('expense','Salaries','Part-time',             1800,'USD','2025-04-28','Payroll — Lena Hassan',      'SAL-APR-004', 0,   'Part-time designer salary'),
    makeTxn('expense','Marketing','Social Media',         1800,'USD','2025-04-12','Meta Ads',                   'MKT-APR-001', 288, 'Spring campaign — Facebook & Instagram'),
    makeTxn('expense','Marketing','Events',               3500,'USD','2025-04-22','GITEX Future Stars',         'MKT-APR-002', 560, 'Trade show booth — GITEX April'),
    makeTxn('expense','Technology','Software Subscriptions',410,'USD','2025-04-01','Amazon Web Services',       'AWS-APR-25',  66,  'Cloud infrastructure — April'),
    makeTxn('expense','Technology','Software Subscriptions',189,'USD','2025-04-01','Salesforce CRM',            'CRM-APR-25',  30,  'CRM subscription — April'),
    makeTxn('expense','Office Supplies','Equipment',       890,'USD','2025-04-10','Jumbo Electronics',          'OFC-APR-001', 142, 'Webcams and headsets — remote team'),
    makeTxn('expense','Finance & Banking','Bank Fees',     175,'USD','2025-04-30','National Bank',              'BNK-APR-25',  0,   'Monthly banking fees'),
    makeTxn('expense','Finance & Banking','Interest',      420,'USD','2025-04-30','National Bank',              'INT-APR-25',  0,   'Equipment loan interest — April'),
    makeTxn('expense','Maintenance','Cleaning',            250,'USD','2025-04-15','CleanPro Services',          'MNT-APR-001', 0,   'Monthly office deep cleaning'),

    makeTxn('income','Product Sales','Wholesale',        22000,'USD','2025-04-07','Horizon Distribution LLC',   'SLS-APR-001', 0,  'Q2 opening order — enterprise'),
    makeTxn('income','Product Sales','Online',            8900,'USD','2025-04-28','Online Store',               'SLS-APR-002', 0,  'E-commerce sales — April'),
    makeTxn('income','Product Sales','Retail',            6200,'USD','2025-04-14','Gulf Tech Solutions',        'SLS-APR-003', 0,  'Retail software batch — April'),
    makeTxn('income','Service Revenue','Consulting',      8500,'USD','2025-04-09','Emirates Banking Group',     'SRV-APR-001', 0,  'Digital banking advisory — Month 1'),
    makeTxn('income','Service Revenue','Support',         4800,'USD','2025-04-15','Al Noor Group',              'SRV-APR-002', 0,  'Expanded support contract'),
    makeTxn('income','Consulting Fees','Retainer',        5000,'USD','2025-04-01','Al Fardan Holdings',         'CNS-APR-001', 0,  'Monthly retainer — advisory services'),
    makeTxn('income','Consulting Fees','Project-Based',   7200,'USD','2025-04-20','Aldar Properties',           'CNS-APR-002', 0,  'Smart building tech assessment'),
    makeTxn('income','Rental Income','Equipment',         1500,'USD','2025-04-01','Sama Trading Co.',           'RNT-APR-001', 0,  'Server equipment rental — April'),

    // ══════════════════════════════════════════════════
    // MAY 2025
    // ══════════════════════════════════════════════════

    makeTxn('expense','Rent & Utilities','Office Rent',    2800,'USD','2025-05-01','City Business Center',     'INV-MAY-001', 0,   'Monthly office rent — May'),
    makeTxn('expense','Rent & Utilities','Electricity',     390,'USD','2025-05-03','National Power Co.',        'ELEC-MAY-25', 0,   'Electricity bill May — summer increase'),
    makeTxn('expense','Rent & Utilities','Internet',        149,'USD','2025-05-03','FiberLink ISP',              'ISP-MAY-25',  0,   'Fiber internet — May'),
    makeTxn('expense','Salaries','Full-time',             5500,'USD','2025-05-28','Payroll — Ahmed Saleh',      'SAL-MAY-001', 0,   'Monthly salary — Senior Developer'),
    makeTxn('expense','Salaries','Full-time',             4800,'USD','2025-05-28','Payroll — Sara Mahmoud',     'SAL-MAY-002', 0,   'Monthly salary — Project Manager'),
    makeTxn('expense','Salaries','Full-time',             4500,'USD','2025-05-28','Payroll — Omar Khaled',      'SAL-MAY-003', 0,   'Monthly salary — Sales Executive'),
    makeTxn('expense','Salaries','Full-time',             3800,'USD','2025-05-28','Payroll — Rania Nasser',     'SAL-MAY-004', 0,   'Monthly salary — Backend Developer'),
    makeTxn('expense','Salaries','Part-time',             1800,'USD','2025-05-28','Payroll — Lena Hassan',      'SAL-MAY-005', 0,   'Part-time designer salary'),
    makeTxn('expense','Salaries','Benefits',              2400,'USD','2025-05-28','Health Insurance Co.',       'SAL-MAY-006', 0,   'Team health insurance — May'),
    makeTxn('expense','Marketing','Social Media',         2100,'USD','2025-05-08','Meta Ads',                   'MKT-MAY-001', 336, 'Summer campaign launch'),
    makeTxn('expense','Marketing','Advertising',          1400,'USD','2025-05-12','Google Ads',                 'MKT-MAY-002', 224, 'Google Ads — May campaign'),
    makeTxn('expense','Technology','Software Subscriptions',450,'USD','2025-05-01','Amazon Web Services',       'AWS-MAY-25',  72,  'Cloud — scaling for Q2 traffic'),
    makeTxn('expense','Technology','Software Subscriptions',189,'USD','2025-05-01','Salesforce CRM',            'CRM-MAY-25',  30,  'CRM subscription — May'),
    makeTxn('expense','Technology','Hardware',            2400,'USD','2025-05-15','Apple',                      'HW-MAY-001',  384, 'MacBook Pro — new developer'),
    makeTxn('expense','Travel','Flights',                 1800,'USD','2025-05-19','Etihad Airways',             'TRV-MAY-001', 0,   'Sales team trip to Riyadh'),
    makeTxn('expense','Travel','Hotels',                   750,'USD','2025-05-20','Hilton Riyadh',              'TRV-MAY-002', 120, 'Hotel — 2 nights Riyadh'),
    makeTxn('expense','Finance & Banking','Bank Fees',     175,'USD','2025-05-31','National Bank',              'BNK-MAY-25',  0,   'Monthly banking fees'),
    makeTxn('expense','Finance & Banking','Interest',      420,'USD','2025-05-31','National Bank',              'INT-MAY-25',  0,   'Equipment loan interest — May'),
    makeTxn('expense','Maintenance','Security',            320,'USD','2025-05-10','SecureTech Systems',         'MNT-MAY-001', 0,   'Office security system maintenance'),

    makeTxn('income','Product Sales','Wholesale',        25000,'USD','2025-05-06','Horizon Distribution LLC',   'SLS-MAY-001', 0,  'Major Q2 wholesale order'),
    makeTxn('income','Product Sales','Online',           10500,'USD','2025-05-25','Online Store',               'SLS-MAY-002', 0,  'E-commerce sales — May (best month)'),
    makeTxn('income','Product Sales','Retail',            7800,'USD','2025-05-12','Gulf Tech Solutions',        'SLS-MAY-003', 0,  'Retail batch — May'),
    makeTxn('income','Service Revenue','Consulting',      9500,'USD','2025-05-08','Emirates Banking Group',     'SRV-MAY-001', 0,  'Digital banking advisory — Month 2'),
    makeTxn('income','Service Revenue','Support',         4800,'USD','2025-05-15','Al Noor Group',              'SRV-MAY-002', 0,  'Support contract — May'),
    makeTxn('income','Service Revenue','Training',        3600,'USD','2025-05-20','Aldar Properties',           'SRV-MAY-003', 0,  'Staff training — smart systems'),
    makeTxn('income','Consulting Fees','Retainer',        5000,'USD','2025-05-01','Al Fardan Holdings',         'CNS-MAY-001', 0,  'Monthly retainer — advisory services'),
    makeTxn('income','Consulting Fees','Project-Based',   8500,'USD','2025-05-18','ADNOC',                      'CNS-MAY-002', 0,  'Oil & gas tech audit — Phase 1'),
    makeTxn('income','Rental Income','Equipment',         1500,'USD','2025-05-01','Sama Trading Co.',           'RNT-MAY-001', 0,  'Server equipment rental — May'),
    makeTxn('income','Commission','Sales Commission',     3200,'USD','2025-05-31','Partner Network',            'COM-MAY-001', 0,  'Q1 performance commission — final'),
    makeTxn('income','Refunds Received','Supplier Refunds',650,'USD','2025-05-22','Dell Technologies',          'REF-MAY-001', 0,  'Returned defective equipment refund'),
  ];
}

// ── Invoice / Document demo builder ───────────────────────────────────────────

function docUid(): string { return 'ddoc_' + Math.random().toString(36).substr(2, 9); }
function liId():  string { return 'li_'   + Math.random().toString(36).substr(2, 9); }
function alId():  string { return 'al_'   + Math.random().toString(36).substr(2, 9); }

function li(desc: string, qty: number, unit: number): LineItem {
  return { id: liId(), description: desc, quantity: qty, unitPrice: unit, amount: +(qty * unit).toFixed(2) };
}

function makeDoc(
  fileName: string,
  vendor: string,
  amount: number,
  currency: string,
  status: 'approved' | 'extracted' | 'rejected',
  createdAt: string,
  confidence: number,
  ed: ExtractedData,
  rejectReason?: string
): Document {
  const auditLogs: any[] = [
    { id: alId(), timestamp: createdAt, user: 'System', action: 'Uploaded', notes: `File uploaded: ${fileName}` },
    { id: alId(), timestamp: createdAt, user: 'AI Engine', action: 'Extracted', notes: `OCR extraction complete. Confidence: ${confidence}%` },
  ];
  if (status === 'approved') {
    auditLogs.push({ id: alId(), timestamp: createdAt, user: 'Sara Mahmoud', action: 'Approved', notes: 'Invoice matches ledger, approved for payout.' });
  }
  if (status === 'rejected') {
    auditLogs.push({ id: alId(), timestamp: createdAt, user: 'Sara Mahmoud', action: 'Rejected', notes: rejectReason || 'Invoice amounts do not match order ledger.' });
  }
  return {
    id: docUid(),
    fileName,
    fileSize: Math.floor(Math.random() * 400000) + 80000,
    vendor,
    amount,
    currency,
    status,
    createdAt,
    confidenceScore: confidence,
    extractedData: ed,
    auditLogs,
    rawText: '__demo__',
    filePath: '__demo__'
  };
}

function buildDemoDocuments(): Document[] {
  return [

    // ── December 2024 ──────────────────────────────────────────────────────

    makeDoc('INV-CBC-DEC2024.pdf', 'City Business Center', 2800, 'USD', 'approved', '2024-12-01T09:00:00Z', 96, {
      vendorName: 'City Business Center', taxId: 'TAX-CBC-44821',
      invoiceNumber: 'INV-DEC-001', invoiceDate: '2024-12-01', dueDate: '2024-12-15',
      subtotal: 2800, taxAmount: 0, grandTotal: 2800, paymentTerms: 'Net 15',
      lineItems: [li('Office Rent — December 2024', 1, 2800)]
    }),

    makeDoc('AWS-DEC2024.pdf', 'Amazon Web Services', 394, 'USD', 'approved', '2024-12-03T10:15:00Z', 98, {
      vendorName: 'Amazon Web Services', taxId: 'US-AWS-20241203',
      invoiceNumber: 'AWS-DEC-24', invoiceDate: '2024-12-01', dueDate: '2024-12-01',
      subtotal: 340, taxAmount: 54, grandTotal: 394, paymentTerms: 'Immediate',
      lineItems: [
        li('EC2 Compute — t3.large × 2', 720, 0.28),
        li('S3 Storage — 500GB', 1, 11.50),
        li('RDS Database — db.t3.medium', 720, 0.068),
        li('CloudFront CDN', 1, 32.00),
      ]
    }),

    makeDoc('EMIRATES-DEC2024.pdf', 'Emirates Airlines', 1450, 'USD', 'approved', '2024-12-05T14:30:00Z', 91, {
      vendorName: 'Emirates Airlines', taxId: 'AE-EK-88201',
      invoiceNumber: 'TRV-DEC-001', invoiceDate: '2024-12-04', dueDate: '2024-12-04',
      subtotal: 1450, taxAmount: 0, grandTotal: 1450, paymentTerms: 'Immediate',
      lineItems: [
        li('Business Class — DXB Return (CEO)', 1, 850),
        li('Economy Class — DXB Return (PM)', 1, 600),
      ]
    }),

    makeDoc('META-ADS-DEC2024.pdf', 'Meta Ads', 1392, 'USD', 'approved', '2024-12-10T08:00:00Z', 94, {
      vendorName: 'Meta Platforms Inc.', taxId: 'US-META-15243',
      invoiceNumber: 'MKT-DEC-001', invoiceDate: '2024-12-10', dueDate: '2024-12-10',
      subtotal: 1200, taxAmount: 192, grandTotal: 1392, paymentTerms: 'Immediate',
      lineItems: [
        li('Facebook Campaign — Q4 Retargeting', 1, 700),
        li('Instagram Story Ads — Product Launch', 1, 500),
      ]
    }),

    makeDoc('NOOR-GROUP-DEC2024.pdf', 'Al Noor Group', 3200, 'USD', 'approved', '2024-12-15T11:00:00Z', 93, {
      vendorName: 'Al Noor Group', taxId: 'AE-NOOR-77412',
      invoiceNumber: 'SRV-DEC-001', invoiceDate: '2024-12-15', dueDate: '2024-12-30',
      subtotal: 3200, taxAmount: 0, grandTotal: 3200, paymentTerms: 'Net 15',
      lineItems: [
        li('Annual Support Contract — Q4 Installment', 1, 2400),
        li('Emergency Response SLA Add-on', 1, 800),
      ]
    }),

    // ── January 2025 ──────────────────────────────────────────────────────

    makeDoc('CBC-JAN2025.pdf', 'City Business Center', 2800, 'USD', 'approved', '2025-01-01T09:00:00Z', 97, {
      vendorName: 'City Business Center', taxId: 'TAX-CBC-44821',
      invoiceNumber: 'INV-JAN-001', invoiceDate: '2025-01-01', dueDate: '2025-01-15',
      subtotal: 2800, taxAmount: 0, grandTotal: 2800, paymentTerms: 'Net 15',
      lineItems: [li('Office Rent — January 2025', 1, 2800)]
    }),

    makeDoc('DELL-JAN2025.pdf', 'Dell Technologies', 2088, 'USD', 'approved', '2025-01-15T13:00:00Z', 95, {
      vendorName: 'Dell Technologies', taxId: 'US-DELL-30021',
      invoiceNumber: 'HW-JAN-001', invoiceDate: '2025-01-15', dueDate: '2025-01-30',
      subtotal: 1800, taxAmount: 288, grandTotal: 2088, paymentTerms: 'Net 15',
      lineItems: [
        li('Dell XPS 15 Developer Workstation', 1, 1100),
        li('Dell UltraSharp 27" Monitor × 2', 2, 350),
      ]
    }),

    makeDoc('HORIZON-JAN2025.pdf', 'Horizon Distribution LLC', 14500, 'USD', 'approved', '2025-01-08T10:00:00Z', 89, {
      vendorName: 'Horizon Distribution LLC', taxId: 'AE-HDL-92301',
      invoiceNumber: 'SLS-JAN-001', invoiceDate: '2025-01-08', dueDate: '2025-01-23',
      subtotal: 14500, taxAmount: 0, grandTotal: 14500, paymentTerms: 'Net 15',
      lineItems: [
        li('Enterprise License — Pro Suite × 50 seats', 50, 220),
        li('Implementation & Onboarding Package', 1, 3500),
      ]
    }),

    makeDoc('TAX-AUTH-JAN2025.pdf', 'Tax Authority', 3200, 'USD', 'approved', '2025-01-15T09:30:00Z', 92, {
      vendorName: 'Federal Tax Authority', taxId: 'GOV-FTA-00001',
      invoiceNumber: 'TAX-JAN-25', invoiceDate: '2025-01-15', dueDate: '2025-01-15',
      subtotal: 3200, taxAmount: 0, grandTotal: 3200, paymentTerms: 'Immediate',
      lineItems: [li('Corporate Tax Payment — Q4 2024', 1, 3200)]
    }),

    makeDoc('GITEX-MKT-JAN2025.pdf', 'Grand Hyatt Events', 2552, 'USD', 'rejected', '2025-01-20T11:00:00Z', 78, {
      vendorName: 'Grand Hyatt Events', taxId: 'AE-GHH-55103',
      invoiceNumber: 'MKT-JAN-002', invoiceDate: '2025-01-20', dueDate: '2025-02-05',
      subtotal: 2200, taxAmount: 352, grandTotal: 2552, paymentTerms: 'Net 15',
      lineItems: [
        li('Event Venue Rental — Full Day', 1, 1500),
        li('AV Equipment & Setup', 1, 400),
        li('Catering — 50 guests', 50, 6),
      ]
    }, 'Invoice total does not match purchase order PO-2025-014. Requires vendor correction.'),

    // ── February 2025 ──────────────────────────────────────────────────────

    makeDoc('CBC-FEB2025.pdf', 'City Business Center', 2800, 'USD', 'approved', '2025-02-01T09:00:00Z', 97, {
      vendorName: 'City Business Center', taxId: 'TAX-CBC-44821',
      invoiceNumber: 'INV-FEB-001', invoiceDate: '2025-02-01', dueDate: '2025-02-15',
      subtotal: 2800, taxAmount: 0, grandTotal: 2800, paymentTerms: 'Net 15',
      lineItems: [li('Office Rent — February 2025', 1, 2800)]
    }),

    makeDoc('EMIRATES-BANK-FEB2025.pdf', 'Emirates Banking Group', 4800, 'USD', 'approved', '2025-02-05T10:00:00Z', 88, {
      vendorName: 'Emirates Banking Group', taxId: 'AE-EBG-11203',
      invoiceNumber: 'SRV-FEB-001', invoiceDate: '2025-02-05', dueDate: '2025-02-20',
      subtotal: 4800, taxAmount: 0, grandTotal: 4800, paymentTerms: 'Net 15',
      lineItems: [
        li('Staff Training Workshop — Day 1', 1, 2500),
        li('Staff Training Workshop — Day 2', 1, 2000),
        li('Training Materials & Workbooks', 20, 15),
      ]
    }),

    makeDoc('PRODESIGN-FEB2025.pdf', 'ProDesign Agency', 2500, 'USD', 'approved', '2025-02-20T14:00:00Z', 90, {
      vendorName: 'ProDesign Agency', taxId: 'AE-PDA-66102',
      invoiceNumber: 'SAL-FEB-005', invoiceDate: '2025-02-20', dueDate: '2025-03-07',
      subtotal: 2500, taxAmount: 0, grandTotal: 2500, paymentTerms: 'Net 15',
      lineItems: [
        li('UI/UX Design — Website Redesign (Phase 1)', 1, 1500),
        li('Brand Identity Refresh — Logo & Guidelines', 1, 1000),
      ]
    }),

    makeDoc('IKEA-BUSINESS-FEB2025.pdf', 'IKEA Business', 1392, 'USD', 'approved', '2025-02-10T11:30:00Z', 93, {
      vendorName: 'IKEA Business Solutions', taxId: 'AE-IKEA-30211',
      invoiceNumber: 'OFC-FEB-001', invoiceDate: '2025-02-10', dueDate: '2025-02-25',
      subtotal: 1200, taxAmount: 192, grandTotal: 1392, paymentTerms: 'Net 15',
      lineItems: [
        li('MARKUS Office Chair × 6', 6, 120),
        li('BEKANT Conference Table 160×80', 1, 480),
      ]
    }),

    // ── March 2025 ──────────────────────────────────────────────────────────

    makeDoc('CBC-MAR2025.pdf', 'City Business Center', 2800, 'USD', 'approved', '2025-03-01T09:00:00Z', 97, {
      vendorName: 'City Business Center', taxId: 'TAX-CBC-44821',
      invoiceNumber: 'INV-MAR-001', invoiceDate: '2025-03-01', dueDate: '2025-03-15',
      subtotal: 2800, taxAmount: 0, grandTotal: 2800, paymentTerms: 'Net 15',
      lineItems: [li('Office Rent — March 2025', 1, 2800)]
    }),

    makeDoc('QATAR-AIR-MAR2025.pdf', 'Qatar Airways', 3080, 'USD', 'approved', '2025-03-12T08:00:00Z', 87, {
      vendorName: 'Qatar Airways', taxId: 'QA-QR-10021',
      invoiceNumber: 'TRV-MAR-001', invoiceDate: '2025-03-12', dueDate: '2025-03-12',
      subtotal: 2100, taxAmount: 0, grandTotal: 2100, paymentTerms: 'Immediate',
      lineItems: [
        li('Economy Class DXB–RUH Return (Ahmed)', 1, 720),
        li('Economy Class DXB–RUH Return (Sara)', 1, 720),
        li('Economy Class DXB–RUH Return (Omar)', 1, 660),
      ]
    }),

    makeDoc('HORIZON-MAR2025.pdf', 'Horizon Distribution LLC', 18500, 'USD', 'approved', '2025-03-05T10:00:00Z', 92, {
      vendorName: 'Horizon Distribution LLC', taxId: 'AE-HDL-92301',
      invoiceNumber: 'SLS-MAR-001', invoiceDate: '2025-03-05', dueDate: '2025-03-20',
      subtotal: 18500, taxAmount: 0, grandTotal: 18500, paymentTerms: 'Net 15',
      lineItems: [
        li('Enterprise License — Pro Suite × 80 seats', 80, 220),
        li('Priority Support Package — Annual', 1, 1900),
      ]
    }),

    makeDoc('MAJID-MAR2025.pdf', 'Majid Al Futtaim', 9800, 'USD', 'approved', '2025-03-10T13:00:00Z', 95, {
      vendorName: 'Majid Al Futtaim Holding', taxId: 'AE-MAF-88201',
      invoiceNumber: 'SRV-MAR-001', invoiceDate: '2025-03-10', dueDate: '2025-03-25',
      subtotal: 9800, taxAmount: 0, grandTotal: 9800, paymentTerms: 'Net 15',
      lineItems: [
        li('ERP Implementation Consulting — Week 1-2', 2, 3000),
        li('System Architecture Review', 1, 2500),
        li('Custom Module Development', 1, 2300),
      ]
    }),

    // ── April 2025 ──────────────────────────────────────────────────────────

    makeDoc('CBC-APR2025.pdf', 'City Business Center', 2800, 'USD', 'approved', '2025-04-01T09:00:00Z', 97, {
      vendorName: 'City Business Center', taxId: 'TAX-CBC-44821',
      invoiceNumber: 'INV-APR-001', invoiceDate: '2025-04-01', dueDate: '2025-04-15',
      subtotal: 2800, taxAmount: 0, grandTotal: 2800, paymentTerms: 'Net 15',
      lineItems: [li('Office Rent — April 2025', 1, 2800)]
    }),

    makeDoc('GITEX-APR2025.pdf', 'GITEX Future Stars', 4060, 'USD', 'approved', '2025-04-22T10:00:00Z', 84, {
      vendorName: 'GITEX Future Stars Organizing Committee', taxId: 'AE-GITEX-00102',
      invoiceNumber: 'MKT-APR-002', invoiceDate: '2025-04-22', dueDate: '2025-05-07',
      subtotal: 3500, taxAmount: 560, grandTotal: 4060, paymentTerms: 'Net 15',
      lineItems: [
        li('Trade Show Booth — Standard 9m² (3 days)', 1, 2200),
        li('Booth Setup & Branding', 1, 800),
        li('Badge Registrations × 5 staff', 5, 100),
      ]
    }),

    makeDoc('ALDAR-APR2025.pdf', 'Aldar Properties', 7200, 'USD', 'approved', '2025-04-20T11:00:00Z', 96, {
      vendorName: 'Aldar Properties PJSC', taxId: 'AE-ALDAR-30041',
      invoiceNumber: 'CNS-APR-002', invoiceDate: '2025-04-20', dueDate: '2025-05-05',
      subtotal: 7200, taxAmount: 0, grandTotal: 7200, paymentTerms: 'Net 15',
      lineItems: [
        li('Smart Building Technology Assessment', 1, 4500),
        li('Feasibility Report & Recommendations', 1, 2700),
      ]
    }),

    makeDoc('SALESFORCE-APR2025.pdf', 'Salesforce', 219, 'USD', 'extracted', '2025-04-01T08:30:00Z', 97, {
      vendorName: 'Salesforce Inc.', taxId: 'US-SF-44201',
      invoiceNumber: 'CRM-APR-25', invoiceDate: '2025-04-01', dueDate: '2025-04-01',
      subtotal: 189, taxAmount: 30, grandTotal: 219, paymentTerms: 'Immediate',
      lineItems: [
        li('Sales Cloud — Professional Edition × 3 users', 3, 63),
      ]
    }),

    // ── May 2025 ──────────────────────────────────────────────────────────

    makeDoc('CBC-MAY2025.pdf', 'City Business Center', 2800, 'USD', 'approved', '2025-05-01T09:00:00Z', 97, {
      vendorName: 'City Business Center', taxId: 'TAX-CBC-44821',
      invoiceNumber: 'INV-MAY-001', invoiceDate: '2025-05-01', dueDate: '2025-05-15',
      subtotal: 2800, taxAmount: 0, grandTotal: 2800, paymentTerms: 'Net 15',
      lineItems: [li('Office Rent — May 2025', 1, 2800)]
    }),

    makeDoc('APPLE-MAY2025.pdf', 'Apple', 2784, 'USD', 'approved', '2025-05-15T14:00:00Z', 99, {
      vendorName: 'Apple Inc.', taxId: 'US-APPLE-00001',
      invoiceNumber: 'HW-MAY-001', invoiceDate: '2025-05-15', dueDate: '2025-05-15',
      subtotal: 2400, taxAmount: 384, grandTotal: 2784, paymentTerms: 'Immediate',
      lineItems: [
        li('MacBook Pro 14" M3 Pro — Space Black', 1, 1999),
        li('Apple Magic Mouse', 1, 79),
        li('Apple Magic Keyboard with Touch ID', 1, 129),
        li('USB-C Hub — CalDigit TS4', 1, 193),
      ]
    }),

    makeDoc('ADNOC-MAY2025.pdf', 'ADNOC', 8500, 'USD', 'approved', '2025-05-18T10:00:00Z', 91, {
      vendorName: 'Abu Dhabi National Oil Company', taxId: 'AE-ADNOC-00001',
      invoiceNumber: 'CNS-MAY-002', invoiceDate: '2025-05-18', dueDate: '2025-06-02',
      subtotal: 8500, taxAmount: 0, grandTotal: 8500, paymentTerms: 'Net 15',
      lineItems: [
        li('Oil & Gas Tech Infrastructure Audit — Phase 1', 1, 5500),
        li('Cybersecurity Vulnerability Assessment', 1, 2000),
        li('Executive Summary Report', 1, 1000),
      ]
    }),

    makeDoc('HORIZON-MAY2025.pdf', 'Horizon Distribution LLC', 25000, 'USD', 'approved', '2025-05-06T09:00:00Z', 93, {
      vendorName: 'Horizon Distribution LLC', taxId: 'AE-HDL-92301',
      invoiceNumber: 'SLS-MAY-001', invoiceDate: '2025-05-06', dueDate: '2025-05-21',
      subtotal: 25000, taxAmount: 0, grandTotal: 25000, paymentTerms: 'Net 15',
      lineItems: [
        li('Enterprise License — Premium Suite × 100 seats', 100, 220),
        li('Dedicated Account Manager — Annual', 1, 3000),
      ]
    }),

    makeDoc('ETIHAD-MAY2025.pdf', 'Etihad Airways', 1800, 'USD', 'extracted', '2025-05-19T07:30:00Z', 85, {
      vendorName: 'Etihad Airways', taxId: 'AE-EY-10041',
      invoiceNumber: 'TRV-MAY-001', invoiceDate: '2025-05-19', dueDate: '2025-05-19',
      subtotal: 1800, taxAmount: 0, grandTotal: 1800, paymentTerms: 'Immediate',
      lineItems: [
        li('Economy Class AUH–RUH Return (Omar)', 1, 580),
        li('Economy Class AUH–RUH Return (Rania)', 1, 620),
        li('Economy Class AUH–RUH Return (Ahmed)', 1, 600),
      ]
    }),

  ];
}

@Injectable({ providedIn: 'root' })
export class DemoDataService {

  private get api(): any { return (window as any).electronAPI; }

  constructor(
    private txnService: TransactionService,
    private docService: DocumentService
  ) {}

  // ── Transactions ────────────────────────────────────────────────────────────

  addDemoData(): Observable<number> {
    return this.txnService.bulkSave(buildDemoTransactions());
  }

  async resetDemoData(): Promise<number> {
    let deleted = 0;
    if (this.api?.deleteDemoData) {
      deleted = await this.api.deleteDemoData();
    } else {
      console.warn('[DemoData] deleteDemoData IPC not available.');
    }
    await this.txnService.reloadTransactions();
    return deleted;
  }

  // ── Invoices / Documents ────────────────────────────────────────────────────

  async addDemoDocuments(): Promise<number> {
    const docs = buildDemoDocuments();
    let saved = 0;
    for (const doc of docs) {
      try {
        await this.docService.saveDocumentDirect(doc);
        saved++;
      } catch (e) {
        console.warn('[DemoData] Failed to save demo doc:', doc.fileName, e);
      }
    }
    return saved;
  }

  async resetDemoDocuments(): Promise<number> {
    let deleted = 0;
    if (this.api?.deleteDemoDocuments) {
      deleted = await this.api.deleteDemoDocuments();
    } else {
      console.warn('[DemoData] deleteDemoDocuments IPC not available.');
    }
    this.docService.reloadDocuments();
    return deleted;
  }
}
