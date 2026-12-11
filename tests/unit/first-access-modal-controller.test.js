import test from 'node:test';
import assert from 'node:assert/strict';
import { createFirstAccessModalController } from '../../src/ui/controllers/first-access-modal-controller.js';

test('first-access-modal-controller — inicializa fechado e responde a open/close', () => {
  let mounted = false;
  const mockContainer = {
    _preactRoot: null,
  };

  const controller = createFirstAccessModalController({
    getContainer: () => mockContainer,
    getState: () => ({ subjects: [] }),
    isDemoMode: () => false,
    isTestMode: () => false,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  assert.equal(controller.isOpen(), false);
  controller.open();
  assert.equal(controller.isOpen(), true);
  assert.equal(controller.getActiveView(), 'welcome');
  controller.openSalesLanding();
  assert.equal(controller.isOpen(), true);
  assert.equal(controller.getActiveView(), 'landing');
  controller.openPaywall('annual', 'Simulador');
  assert.equal(controller.getActiveView(), 'paywall');
  controller.openLegal('terms');
  assert.equal(controller.getActiveView(), 'legal');
  controller.openCatalog();
  assert.equal(controller.getActiveView(), 'catalog');
  controller.close();
  assert.equal(controller.isOpen(), false);
});

test('first-access-modal-controller — checkAndTrigger não abre o modal sozinho no primeiro acesso (o cartão da Visão geral é a entrada, D-J)', () => {
  const mockContainer = {
    _preactRoot: null,
  };

  const mockStorage = {
    store: {},
    getItem(k) {
      return this.store[k] || null;
    },
    setItem(k, v) {
      this.store[k] = v;
    },
  };

  const controller = createFirstAccessModalController({
    getContainer: () => mockContainer,
    getState: () => ({
      subjects: [],
      studySessions: [],
      studyPlans: [],
      questoes: [],
      examDate: null,
    }),
    isDemoMode: () => false,
    isTestMode: () => false,
    storage: mockStorage,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  const didTrigger = controller.checkAndTrigger();
  assert.equal(didTrigger, false);
  assert.equal(controller.isOpen(), false);
});

test('first-access-modal-controller — checkAndTrigger não abre quando já há matérias', () => {
  const controller = createFirstAccessModalController({
    getContainer: () => null,
    getState: () => ({
      subjects: [{ id: 's1', name: 'Direito' }],
      studySessions: [],
      studyPlans: [],
      questoes: [],
      examDate: null,
    }),
    isDemoMode: () => false,
    isTestMode: () => false,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  const didTrigger = controller.checkAndTrigger();
  assert.equal(didTrigger, false);
  assert.equal(controller.isOpen(), false);
});

test('first-access-modal-controller — ?admin=1 leva ao portal de analytics, sem backoffice no app', () => {
  const mockContainer = { _preactRoot: null };
  const assigned = [];
  const mockWindow = {
    location: { search: '?admin=1', assign: url => assigned.push(url) },
    document: {},
    addEventListener: () => {},
  };

  const controller = createFirstAccessModalController({
    getContainer: () => mockContainer,
    getState: () => ({ subjects: [{ id: 's1' }] }), // Mesmo com matérias existentes
    isDemoMode: () => false,
    isTestMode: () => false,
    window: mockWindow,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  const didTrigger = controller.checkAndTrigger();
  assert.equal(didTrigger, true);
  assert.deepEqual(assigned, ['/analytics.html']);
  assert.equal(controller.isOpen(), false);
});

test('first-access-modal-controller — checkAndTrigger abre legal quando ?legal=privacy', () => {
  const mockContainer = { _preactRoot: null };
  const mockWindow = {
    location: { search: '?legal=privacy' },
    document: {},
    addEventListener: () => {},
  };

  const controller = createFirstAccessModalController({
    getContainer: () => mockContainer,
    getState: () => ({ subjects: [{ id: 's1' }] }),
    isDemoMode: () => false,
    isTestMode: () => false,
    window: mockWindow,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  const didTrigger = controller.checkAndTrigger();
  assert.equal(didTrigger, true);
  assert.equal(controller.isOpen(), true);
  assert.equal(controller.getActiveView(), 'legal');
});

test('first-access-modal-controller — checkAndTrigger abre catalogo quando ?catalogo=1', () => {
  const mockContainer = { _preactRoot: null };
  const mockWindow = {
    location: { search: '?catalogo=1' },
    document: {},
    addEventListener: () => {},
  };

  const controller = createFirstAccessModalController({
    getContainer: () => mockContainer,
    getState: () => ({ subjects: [{ id: 's1' }] }),
    isDemoMode: () => false,
    isTestMode: () => false,
    window: mockWindow,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  const didTrigger = controller.checkAndTrigger();
  assert.equal(didTrigger, true);
  assert.equal(controller.isOpen(), true);
  assert.equal(controller.getActiveView(), 'catalog');
});

test('first-access-modal-controller — bindGlobalTriggers expõe __EXTRATO_MODALS__ e responde a eventos', () => {
  const mockContainer = { _preactRoot: null };
  const listeners = {};
  const mockWindow = {
    location: { search: '' },
    document: {},
    addEventListener: (event, handler) => {
      listeners[event] = handler;
    },
  };

  const controller = createFirstAccessModalController({
    getContainer: () => mockContainer,
    getState: () => ({ subjects: [{ id: 's1' }] }),
    isDemoMode: () => false,
    isTestMode: () => false,
    window: mockWindow,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  controller.checkAndTrigger();

  assert.ok(mockWindow.__EXTRATO_MODALS__);
  assert.equal(typeof mockWindow.__EXTRATO_MODALS__.openAdmin, 'function');

  // Testar chamada direta via __EXTRATO_MODALS__
  mockWindow.__EXTRATO_MODALS__.openAdmin();
  assert.equal(controller.getActiveView(), 'closed');

  // Testar disparo de evento
  assert.ok(listeners['open-legal-terms']);
  listeners['open-legal-terms']();
  assert.equal(controller.getActiveView(), 'legal');

  assert.ok(listeners['open-cloud-catalog']);
  listeners['open-cloud-catalog']();
  assert.equal(controller.getActiveView(), 'catalog');
});

test('first-access-modal-controller — ao fechar, devolve o foco a quem abriu (5.5)', async () => {
  const tick = () => new Promise(resolve => setTimeout(resolve, 5));
  const body = { tagName: 'BODY' };
  const doc = { body, activeElement: null, getElementById: () => null, querySelector: () => null };
  let focused = 0;
  const plansButton = {
    isConnected: true,
    focus: () => {
      focused++;
      doc.activeElement = plansButton;
    },
  };
  doc.activeElement = plansButton;
  const controller = createFirstAccessModalController({
    getContainer: () => null,
    getState: () => ({ subjects: [] }),
    isDemoMode: () => false,
    isTestMode: () => false,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
    window: { document: doc },
  });

  controller.openPaywall('annual');
  // Dentro do paywall o foco sai do botão; ao desmontar, cai no body.
  doc.activeElement = body;
  controller.openAuthModal();
  controller.close();
  await tick();
  assert.equal(focused, 1);

  // Se outra coisa já recebeu o foco, não rouba.
  const other = { focus() {} };
  doc.activeElement = plansButton;
  controller.openPaywall('annual');
  doc.activeElement = other;
  controller.close();
  await tick();
  assert.equal(focused, 1);
});

test('first-access-modal-controller — ?landing=1 e #openSalesLandingBtn abrem apresentação do produto', () => {
  const listeners = {};
  const mockContainer = { _preactRoot: null };
  const landingBtn = {
    addEventListener: (event, handler) => {
      listeners[`btn:${event}`] = handler;
    },
  };
  const mockWindow = {
    location: { search: '?landing=1', pathname: '/', href: 'http://localhost/?landing=1' },
    history: { replaceState: () => {} },
    document: {
      getElementById: id => (id === 'openSalesLandingBtn' ? landingBtn : null),
    },
    addEventListener: () => {},
  };

  const controller = createFirstAccessModalController({
    getContainer: () => mockContainer,
    getState: () => ({ subjects: [] }),
    isDemoMode: () => false,
    isTestMode: () => false,
    window: mockWindow,
    onStartGuidedPlan: () => {},
    onStartDemo: () => {},
  });

  const triggered = controller.checkAndTrigger();
  assert.equal(triggered, true);
  assert.equal(controller.getActiveView(), 'landing');

  controller.close();
  assert.equal(controller.isOpen(), false);
  listeners['btn:click']();
  assert.equal(controller.getActiveView(), 'landing');
});

test('first-access-modal-controller — ?start=onboarding abre assistente mesmo com dados locais anteriores', () => {
  let started = 0;
  let replacedUrl = '';
  const mockWindow = {
    location: {
      search: '?start=onboarding',
      pathname: '/app',
      href: 'http://localhost/app?start=onboarding',
    },
    history: {
      state: null,
      replaceState: (_s, _t, next) => {
        replacedUrl = next;
      },
    },
    document: {},
    addEventListener: () => {},
  };

  const controller = createFirstAccessModalController({
    getContainer: () => ({ _preactRoot: null }),
    getState: () => ({
      subjects: [{ id: 's1', name: 'Português', topics: [{ id: 't1', name: 'Crase' }] }],
      studySessions: [{ id: 'ses-1' }],
    }),
    isDemoMode: () => false,
    isTestMode: () => false,
    window: mockWindow,
    onStartGuidedPlan: () => {
      started += 1;
    },
    onStartDemo: () => {},
  });

  const triggered = controller.checkAndTrigger();
  assert.equal(triggered, true);
  assert.equal(started, 1);
  assert.equal(replacedUrl, '/app');
});
