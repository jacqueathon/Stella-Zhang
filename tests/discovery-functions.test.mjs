import test from 'node:test';
import assert from 'node:assert/strict';
import {FUNCTIONS, LEVELS, classifyTitle} from '../dist/discovery-functions.mjs';

test('a practitioner can appear in more than one career function, once per function', () => {
  assert.deepEqual(classifyTitle('Senior Marketing Analyst'), {
    functions:['Marketing', 'Data & analytics'], level:'Practitioners'
  });
  assert.deepEqual(classifyTitle('Financial Analyst, FP&A'), {
    functions:['Finance', 'Data & analytics'], level:'Practitioners'
  });
  assert.deepEqual(classifyTitle('Sales Operations Analyst').functions, ['Sales', 'Data & analytics', 'Operations']);
  assert.deepEqual(classifyTitle('Sales & Marketing Director').functions, ['Sales', 'Marketing']);
});

test('sales titles are distinct from finance, general executives and accountancy', () => {
  for (const title of ['Account Executive', 'Senior Business Development Representative', 'SDR']) {
    assert.deepEqual(classifyTitle(title), {functions:['Sales'], level:'Practitioners'}, title);
  }
  assert.deepEqual(classifyTitle('Account Manager').functions, ['Sales']);
  assert.deepEqual(classifyTitle('Chief Revenue Officer'), {functions:['Sales'],level:'Leaders'});
  for (const title of ['Senior Accountant', 'Commercial Banking', 'FP & A Associate', 'Credit Analyst', 'Portfolio Manager']) {
    const result = classifyTitle(title);
    assert.ok(result.functions.includes('Finance'), title);
    assert.ok(!result.functions.includes('Sales'), title);
  }
  for (const title of ['Chief Risk Officer', 'Chief Customer Officer', 'Chief Executive Officer']) {
    assert.deepEqual(classifyTitle(title), {functions:[],level:'Leaders'}, title);
  }
});

test('seniority honours specific job titles, including historical speakers', () => {
  const cases = [
    ['Sales Director', 'Sales', 'Leaders'],
    ['Director - Intelligent Devices, Sales', 'Sales', 'Leaders'],
    ['Sales Manager', 'Sales', 'Managers'],
    ['Associate Marketing Manager', 'Marketing', 'Managers'],
    ['Operations Manager', 'Operations', 'Managers'],
    ['Private Equity Analyst', 'Finance', 'Practitioners'],
    ['Audit Senior Associate', 'Finance', 'Practitioners'],
    ['Servicing & Loyalty Analytics Senior Associate', 'Data & analytics', 'Practitioners'],
    ['Brand Specialist', 'Marketing', 'Practitioners'],
    ['Recruiting Coordinator', 'Human resources', 'Practitioners'],
    ['Software Engineer', 'Technology', 'Practitioners'],
    ['Associate Consultant', 'Consulting', 'Practitioners'],
    ['Product Designer', 'Product & design', 'Practitioners'],
    ['Marketing Intern', 'Marketing', 'Students & interns'],
    ['Professor of Finance', 'Finance', 'Academics'],
    ['Director, Public Policy', 'Legal & policy', 'Leaders'],
    ['Chief Medical Officer', 'Healthcare', 'Leaders'],
    ['VP, Supply Chain', 'Operations', 'Leaders']
  ];
  for (const [title, field, level] of cases) {
    const result = classifyTitle(title);
    assert.ok(result.functions.includes(field), title);
    assert.equal(result.level, level, title);
  }
});

test('an explicit career function does not need a seniority claim', () => {
  assert.deepEqual(classifyTitle('Talent Acquisition, University & Early Careers'), {
    functions:['Human resources'], level:'Unspecified'
  });
  assert.deepEqual(classifyTitle('Strategic Partnerships Lead, AI & Next-Gen Computing').functions, ['Sales', 'Technology']);
});

test('matching is local to the title and conservative about missing data', () => {
  for (const title of [null, undefined, 42, ['Marketing'], {title:'Finance'}, '', 'N/A', 'No title listed', 'Speaker']) {
    assert.deepEqual(classifyTitle(title), {functions:[],level:'Unspecified'});
  }
  assert.deepEqual(classifyTitle('CEO at Marketing Analytics Inc.').functions, []);
  assert.deepEqual(classifyTitle('Engineer @ Sales Group').functions, ['Technology']);
  assert.deepEqual(classifyTitle('University of Finance').functions, []);
  assert.deepEqual(classifyTitle('  SALES–MANAGER  '), classifyTitle('Sales Manager'));
  assert.deepEqual(classifyTitle('Human Resources Business Partner').functions, ['Human resources']);
});

test('labels have stable display order and results never mutate the filter lists', () => {
  for (const labels of [FUNCTIONS, LEVELS]) {
    assert.ok(Object.isFrozen(labels));
    assert.equal(new Set(labels).size, labels.length);
  }
  const result = classifyTitle('Marketing Analyst');
  result.functions.length = 0;
  assert.deepEqual(classifyTitle('Marketing Analyst').functions, ['Marketing','Data & analytics']);
});
