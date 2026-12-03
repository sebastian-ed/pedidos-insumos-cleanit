(() => {
  'use strict';

  const cfg = window.APP_CONFIG || {};
  const configured = Boolean(
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !String(cfg.SUPABASE_URL).includes('REEMPLAZAR_CON_') &&
    !String(cfg.SUPABASE_ANON_KEY).includes('REEMPLAZAR_CON_')
  );

  const STATUS_LABELS = {
    pendiente: 'Pendiente',
    preparacion: 'En preparación',
    enviado: 'Enviado',
    entregado: 'Entregado',
    cancelado: 'Cancelado'
  };

  const PRIORITY_LABELS = { normal: 'Normal', urgente: 'Urgente' };
  const ROLE_LABELS = { admin: 'Administrador', supplier: 'Proveedor', operator: 'Supervisor' };
  const FULL_ADMIN_ROLE = 'admin';
  const NAON_DISCOUNT_PERCENT = 7;
  const DEFAULT_VAT_PERCENT = 21;
  const INVOICE_AI_FUNCTION = 'analyze-invoice';

  const STATUS_OPTIONS = Object.entries(STATUS_LABELS)
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join('');

  const S = {
    sb: null,
    session: null,
    profile: null,
    mode: 'signed-out',
    services: [],
    materials: [],
    orders: [],
    orderItems: [],
    profiles: [],
    history: [],
    priceHistory: [],
    serviceMaterialExclusions: [],
    serviceMaterialsSaving: false,
    selectedServiceMaterialsId: null,
    serviceMaterialsDraftHidden: new Set(),
    publicServiceId: null,
    orderReporterName: '',
    draft: new Map(),
    extras: [],
    tab: 'dashboard',
    selectedOrderId: null,
    orderEditDraft: [],
    orderEditOriginalUpdatedAt: null,
    orderEditMode: false,
    orderEditPickupAtNaon: true,
    lastSuccessText: '',
    channel: null,
    refreshTimer: null,
    lastBudgetStatus: null,
    initialized: false,
    passwordRecovery: false,
    consumptionRows: [],
    consumptionServiceRows: [],
    consumptionAnalyticsRows: [],
    consumptionOverviewRows: [],
    consumptionRangeRows: [],
    consumptionRangeServiceRows: [],
    consumptionRangeMonthlyRows: [],
    consumptionMode: 'month',
    consumptionServiceHistoryId: null,
    consumptionProductHistoryKey: null,
    consumptionProductHistoryName: '',
    consumptionProductHistoryServiceId: '',
    consumptionLoadedKey: '',
    consumptionLoading: false,
    consumptionHistoryContext: null,
    consumptionStudioRows: [],
    consumptionStudioServiceRows: [],
    consumptionStudioTotalRows: [],
    consumptionStudioLoadedKey: '',
    consumptionStudioLoading: false,
    consumptionStudioCharts: { trend: null, ranking: null, budget: null },
    consumptionStudioInitialized: false,
    consumptionStudioCustomServices: new Set(),
    consumptionStudioCustomMaterials: new Set(),
    consumptionStudioCustomInitialized: false,
    priceImportWorkbook: null,
    priceImportRows: [],
    priceImportFileName: '',
    priceImportSheetName: '',
    priceImportComparison: null,
    priceImportSelected: new Set(),
    priceImportFilter: 'changes',
    priceImportSearch: '',
    billingImportWorkbook: null,
    billingImportRows: [],
    billingImportFileName: '',
    billingImportSheetName: '',
    billingImportComparison: null,
    billingImportSelected: new Set(),
    billingImportManualMatches: new Map(),
    billingImportFilter: 'changes',
    billingImportSearch: '',
    deferredInstallPrompt: null,
    invoices: [],
    selectedInvoiceId: null,
    invoiceUploadRows: [],
    invoiceReadingEditMode: false,
    invoiceReadingDraft: [],
    invoiceReadingTotalDraft: '',
    invoiceLoadError: null,
    invoiceOcrWorkerPromise: null,
    invoiceOcrLogger: null,
    invoiceOcrCurrentPage: 0,
    invoiceOcrTotalPages: 0,
    invoiceOcrAutoAttempts: new Set(),
    invoiceOcrRunning: false,
    invoiceVatDefaultRate: 21,
    invoiceVatBatchRows: [],
    invoiceVatBatchLoaded: false,
    invoiceSelected: new Set(),
    invoicePriceReferenceDraft: null,
    orderPdfSelected: new Set(),
    orderStatusTimelineByOrder: new Map()
  };

  const E = {};
  const M = {};
  const dtf = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });

  function isFullAdmin() { return S.profile?.role === FULL_ADMIN_ROLE; }
  function isSupplier() { return S.profile?.role === 'supplier'; }
  function canOperateOrders() { return ['admin', 'supplier'].includes(S.profile?.role); }
  function canManageMasterData() { return isFullAdmin(); }
  function canManageUsers() { return isFullAdmin(); }
  function allowedTabs() { return isFullAdmin() ? ['dashboard','orders','invoices','consumption','materials','services','users','history'] : ['dashboard','orders','history']; }

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    if (S.initialized) return;
    S.initialized = true;

    document.querySelectorAll('[id]').forEach((node) => { E[node.id] = node; });

    M.adminLogin = new bootstrap.Modal(E.adminLoginModal);
    M.extraMaterial = new bootstrap.Modal(E.extraMaterialModal);
    M.orderSuccess = new bootstrap.Modal(E.orderSuccessModal);
    M.orderDetail = new bootstrap.Modal(E.orderDetailModal);
    M.invoiceDetail = new bootstrap.Modal(E.invoiceDetailModal);
    M.invoiceVatReconciliation = new bootstrap.Modal(E.invoiceVatReconciliationModal);
    M.service = new bootstrap.Modal(E.serviceModal);
    M.serviceMaterials = new bootstrap.Modal(E.serviceMaterialsModal);
    M.material = new bootstrap.Modal(E.materialModal);
    M.priceImport = new bootstrap.Modal(E.priceImportModal);
    M.billingImport = new bootstrap.Modal(E.billingImportModal);
    M.user = new bootstrap.Modal(E.userModal);
    M.consumptionHistory = new bootstrap.Modal(E.consumptionHistoryModal);
    M.consumptionAudit = new bootstrap.Modal(E.consumptionAuditModal);
    M.consumptionServiceHistory = new bootstrap.Modal(E.consumptionServiceHistoryModal);
    M.consumptionProductHistory = new bootstrap.Modal(E.consumptionProductHistoryModal);
    M.toast = new bootstrap.Toast(E.appToast, { delay: 3200 });
    if (E.consumptionMonth) E.consumptionMonth.value = monthInputValue(new Date());
    initializeConsumptionPeriodControls();
    initializeConsumptionAnalyticsStudio();

    bindEvents();
    setupPwa();
    setupSmartHorizontalScrollbars();
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    }

    document.title = cfg.APP_NAME || 'Pedidos Clean It';
    E.appTitle.textContent = document.title;
    E.publicReporterName.value = '';
    E.orderDetailStatus.innerHTML = STATUS_OPTIONS;

    if (!configured) {
      E.loadingScreen.classList.add('d-none');
      E.accessSetupWarning.classList.remove('d-none');
      E.accessLoginButton.disabled = true;
      showLoginGate();
      return;
    }

    S.sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    S.sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        S.passwordRecovery = true;
        S.session = session;
        setTimeout(showPasswordResetView, 0);
        return;
      }
      if (event === 'SIGNED_OUT') {
        setTimeout(() => {
          if (S.mode !== 'signed-out') resetSessionAndShowLogin();
        }, 0);
      }
    });

    try {
      const { data, error } = await S.sb.auth.getSession();
      if (error) throw error;
      const recoveryInUrl = /(?:^|[&#?])type=recovery(?:&|$)/.test(`${window.location.hash}&${window.location.search}`);
      if ((S.passwordRecovery || recoveryInUrl) && data.session) {
        S.passwordRecovery = true;
        S.session = data.session;
        showPasswordResetView();
      } else if (data.session) await routeAuthenticatedSession(data.session);
      else showLoginGate();
    } catch (error) {
      console.error(error);
      showLoginGate();
      showAccessLoginError(error.message || 'No se pudo validar la sesión.');
    } finally {
      E.loadingScreen.classList.add('d-none');
    }
  }

  function bindEvents() {
    E.accessLoginForm.addEventListener('submit', accessLogin);
    E.accessTogglePassword.addEventListener('click', toggleAccessPassword);
    E.forgotPasswordButton.addEventListener('click', sendPasswordRecovery);
    E.passwordResetForm.addEventListener('submit', updateRecoveredPassword);
    E.publicEntryForm.addEventListener('submit', startPublicOrder);
    E.publicServiceSearch.addEventListener('input', handlePublicServiceSearch);
    E.publicServiceSearch.addEventListener('focus', () => renderPublicServiceSuggestions(E.publicServiceSearch.value, true));
    E.publicServiceSearch.addEventListener('keydown', handlePublicServiceSearchKeydown);
    E.publicServiceSelect.addEventListener('change', handlePublicServiceSelectChange);
    E.publicServiceSuggestions.addEventListener('click', handlePublicServiceSuggestionClick);
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.service-search-wrap')) hidePublicServiceSuggestions();
    });
    E.openAdminLoginButton.addEventListener('click', openAdminLogin);
    E.headerAdminLoginButton.addEventListener('click', openAdminLogin);
    E.switchServiceButton.addEventListener('click', requestServiceSwitch);
    E.emptySwitchServiceButton.addEventListener('click', requestServiceSwitch);
    E.loginForm.addEventListener('submit', login);
    E.togglePassword.addEventListener('click', togglePassword);
    E.logoutButton.addEventListener('click', logout);
    E.publicLogoutButton.addEventListener('click', logout);

    E.operatorSearch.addEventListener('input', renderOperatorGrid);
    E.operatorCategory.addEventListener('change', renderOperatorGrid);
    E.operatorPriority.addEventListener('change', renderOperatorMetrics);
    E.addExtraMaterialButton.addEventListener('click', openExtraMaterial);
    E.extraMaterialForm.addEventListener('submit', addExtraMaterial);
    E.operatorSaveButton.addEventListener('click', submitOrder);
    E.copySuccessButton.addEventListener('click', () => copyText(S.lastSuccessText));
    E.newOrderButton.addEventListener('click', startAnotherOrder);

    E.refreshAdminButton.addEventListener('click', () => refreshAdmin(true));
    E.ordersSearch.addEventListener('input', renderOrders);
    E.ordersServiceFilter.addEventListener('change', renderOrders);
    E.ordersStatusFilter.addEventListener('change', renderOrders);
    E.ordersPriorityFilter.addEventListener('change', renderOrders);
    E.ordersAccountingFilter.addEventListener('change', renderOrders);
    document.getElementById('ordersBudgetMode').addEventListener('change', () => renderOrdersBudgetSummary());
    document.getElementById('ordersBudgetSelected').addEventListener('change', () => renderOrdersBudgetSummary());
    document.getElementById('ordersBudgetCards').addEventListener('click', (event) => {
      const button = event.target.closest('[data-orders-budget-category]');
      if (!button) return;
      S.ordersBudgetCategory = S.ordersBudgetCategory === button.dataset.ordersBudgetCategory ? '' : button.dataset.ordersBudgetCategory;
      renderOrdersBudgetSummary();
    });
    E.ordersAssignPeriod.addEventListener('change', () => renderOrdersPdfToolbar());
    E.ordersTableBody.addEventListener('change', handleOrderPdfSelectionChange);
    E.assignOrdersPeriodButton.addEventListener('click', assignSelectedOrdersAccountingPeriod);
    E.clearOrdersPeriodButton.addEventListener('click', clearSelectedOrdersAccountingPeriod);
    E.ordersPdfSelectAll.addEventListener('change', toggleVisibleOrderPdfSelections);
    E.generateOrdersPdfButton.addEventListener('click', generateSelectedOrdersPdf);
    E.copyOrdersSelectionTotalButton.addEventListener('click', copyOrdersSelectionTotal);
    E.clearOrdersPdfSelectionButton.addEventListener('click', clearOrderPdfSelection);
    E.applyCurrentBillingToOpenOrdersButton.addEventListener('click', applyCurrentBillingToAllOpenOrders);
    E.selectInvoiceFilesButton.addEventListener('click', () => E.invoicePdfInput.click());
    E.invoiceDropZone.addEventListener('click', () => E.invoicePdfInput.click());
    E.invoiceDropZone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); E.invoicePdfInput.click(); }
    });
    ['dragenter','dragover'].forEach((name) => E.invoiceDropZone.addEventListener(name, (event) => {
      event.preventDefault();
      E.invoiceDropZone.classList.add('is-dragging');
    }));
    ['dragleave','drop'].forEach((name) => E.invoiceDropZone.addEventListener(name, (event) => {
      event.preventDefault();
      E.invoiceDropZone.classList.remove('is-dragging');
    }));
    E.invoiceDropZone.addEventListener('drop', (event) => processInvoiceFiles(event.dataTransfer?.files || []));
    E.invoicePdfInput.addEventListener('change', () => processInvoiceFiles(E.invoicePdfInput.files || []));
    E.invoiceSearch.addEventListener('input', renderInvoices);
    E.invoiceStatusFilter.addEventListener('change', renderInvoices);
    E.invoiceTableBody.addEventListener('change', handleInvoiceSelectionChange);
    E.invoiceSelectAll.addEventListener('change', toggleVisibleInvoiceSelections);
    E.deleteSelectedInvoicesButton.addEventListener('click', deleteSelectedInvoices);
    E.clearInvoiceSelectionButton.addEventListener('click', clearInvoiceSelection);
    E.exportSelectedInvoicesPdf.addEventListener('click', () => exportSelectedInvoices('pdf'));
    E.exportSelectedInvoicesXlsx.addEventListener('click', () => exportSelectedInvoices('xlsx'));
    E.openInvoiceVatReconciliationButton.addEventListener('click', openInvoiceVatReconciliation);
    E.invoiceVatGrossInput.addEventListener('input', renderInvoiceVatCalculator);
    E.invoiceVatRateInput.addEventListener('input', renderInvoiceVatCalculator);
    E.invoiceVatCalculatorOrderSelect.addEventListener('change', renderInvoiceVatCalculator);
    E.copyInvoiceVatCalculationButton.addEventListener('click', copyInvoiceVatCalculation);
    E.resetInvoiceVatCalculatorButton.addEventListener('click', resetInvoiceVatCalculator);
    E.invoiceVatDefaultRate.addEventListener('input', handleInvoiceVatDefaultRateChange);
    E.invoiceVatBatchAddButton.addEventListener('click', () => addInvoiceVatBatchRow());
    E.invoiceVatBatchCopyButton.addEventListener('click', copyInvoiceVatBatchSummary);
    E.invoiceVatBatchPdfButton.addEventListener('click', exportInvoiceVatBatchPdf);
    E.invoiceVatBatchXlsxButton.addEventListener('click', exportInvoiceVatBatchXlsx);
    E.invoiceVatBatchClearButton.addEventListener('click', clearInvoiceVatBatch);
    E.invoiceVatBatchPasteToggleButton.addEventListener('click', toggleInvoiceVatBatchPaste);
    E.invoiceVatBatchPasteApplyButton.addEventListener('click', importInvoiceVatBatchPaste);
    E.invoiceVatBatchBody.addEventListener('input', handleInvoiceVatBatchInput);
    E.invoiceVatBatchBody.addEventListener('change', handleInvoiceVatBatchInput);
    E.invoiceVatBatchBody.addEventListener('click', handleInvoiceVatBatchClick);
    E.invoiceVatReconciliationBody.addEventListener('change', handleInvoiceVatTableChange);
    E.invoiceVatReconciliationBody.addEventListener('click', handleInvoiceVatTableClick);
    E.refreshInvoicesButton.addEventListener('click', refreshInvoicesData);
    E.saveInvoiceMatchButton.addEventListener('click', saveInvoiceManualMatch);
    E.openInvoicePdfButton.addEventListener('click', openSelectedInvoicePdf);
    E.reprocessInvoiceOcrButton.addEventListener('click', reprocessSelectedInvoiceWithOcr);
    E.deleteInvoiceButton.addEventListener('click', () => deleteInvoice(S.selectedInvoiceId));
    E.toggleInvoiceReviewedButton.addEventListener('click', toggleInvoiceReviewed);
    E.toggleInvoiceReadingEditButton.addEventListener('click', startInvoiceReadingEdit);
    E.cancelInvoiceReadingEditButton.addEventListener('click', cancelInvoiceReadingEdit);
    E.addInvoiceReadingItemButton.addEventListener('click', addInvoiceReadingItem);
    E.saveInvoiceReadingButton.addEventListener('click', saveInvoiceReading);
    E.invoiceReadingItems.addEventListener('input', handleInvoiceReadingInput);
    E.invoiceReadingTotal.addEventListener('input', () => { S.invoiceReadingTotalDraft = E.invoiceReadingTotal.value; });
    E.invoiceReadingItems.addEventListener('click', handleInvoiceReadingClick);
    E.invoicePriceReferencePickButton.addEventListener('click', () => E.invoicePriceReferenceFile.click());
    E.invoicePriceReferenceFile.addEventListener('change', handleInvoicePriceReferenceFile);
    E.invoicePriceReferenceApplyButton.addEventListener('click', applyInvoicePriceReferenceDraft);
    E.invoicePriceReferenceCancelButton.addEventListener('click', clearInvoicePriceReferenceDraft);
    E.invoicePriceReferenceClearButton.addEventListener('click', clearInvoiceOrderPriceReference);
    E.invoiceDetailModal.addEventListener('hidden.bs.modal', resetInvoiceDetailState);
    E.consumptionPeriodMode.addEventListener('change', handleConsumptionPeriodModeChange);
    E.consumptionMonth.addEventListener('change', () => loadConsumptionReport(true));
    E.consumptionRangeStart.addEventListener('change', () => loadConsumptionReport(true));
    E.consumptionRangeEnd.addEventListener('change', () => loadConsumptionReport(true));
    E.consumptionRangeQuickButtons.addEventListener('click', handleConsumptionQuickRange);
    E.consumptionServiceFilter.addEventListener('change', () => loadConsumptionReport(true));
    E.consumptionSearch.addEventListener('input', renderConsumption);
    E.consumptionProductRankingSort.addEventListener('change', renderConsumptionFullRankings);
    E.consumptionServiceChartMetric?.addEventListener('change', renderConsumptionFullRankings);
    E.consumptionProductChartMetric?.addEventListener('change', renderConsumptionFullRankings);
    E.consumptionTrendMetric?.addEventListener('change', renderConsumption);
    E.consumptionAnalysisView?.addEventListener('change', () => { applyConsumptionAnalysisView(); if(E.consumptionAnalysisView.value==='visual'&&!S.consumptionStudioLoadedKey&&!S.consumptionStudioLoading)loadConsumptionAnalyticsStudio(false); });
    E.consumptionRecurringFilter?.addEventListener('change', renderConsumption);
    E.consumptionStudioPeriod?.addEventListener('change', handleConsumptionStudioPeriodChange);
    E.consumptionStudioApplyButton?.addEventListener('click', () => loadConsumptionAnalyticsStudio(true));
    E.consumptionStudioResetButton?.addEventListener('click', resetConsumptionAnalyticsStudio);
    E.consumptionStudioService?.addEventListener('change', renderConsumptionAnalyticsStudio);
    E.consumptionStudioMaterial?.addEventListener('change', renderConsumptionAnalyticsStudio);
    E.consumptionStudioClassification?.addEventListener('change', renderConsumptionAnalyticsStudio);
    E.consumptionStudioMetric?.addEventListener('change', renderConsumptionAnalyticsStudio);
    E.consumptionStudioBreakdown?.addEventListener('change', renderConsumptionAnalyticsStudio);
    E.consumptionStudioScale?.addEventListener('change', renderConsumptionAnalyticsStudio);
    E.consumptionStudioTopN?.addEventListener('change', handleConsumptionStudioSeriesModeChange);
    E.consumptionStudioProjectionToggle?.addEventListener('change', renderConsumptionAnalyticsStudio);
    E.studioZoomMonths?.addEventListener('change',()=>{S.studioZoomOffset=0;renderConsumptionAnalyticsStudio();});
    E.studioZoomBack?.addEventListener('click',()=>{S.studioZoomOffset=(S.studioZoomOffset||0)+1;renderConsumptionAnalyticsStudio();});
    E.studioZoomForward?.addEventListener('click',()=>{S.studioZoomOffset=Math.max(0,(S.studioZoomOffset||0)-1);renderConsumptionAnalyticsStudio();});
    E.studioExpandTrend?.addEventListener('click',()=>{E.studioTrendViewport?.classList.toggle('is-expanded');const expanded=E.studioTrendViewport?.classList.contains('is-expanded');E.studioExpandTrend.innerHTML=expanded?'Reducir gráfico':'<i class="bi bi-arrows-fullscreen me-1"></i>Ampliar';S.consumptionStudioCharts.trend?.resize();});
    E.studioCompareSelected?.addEventListener('click',()=>{E.studioMonthlyInspector?.scrollIntoView({behavior:'smooth',block:'start'});});
    ['studioInspectorService','studioInspectorMonthA','studioInspectorMonthB'].forEach((id)=>E[id]?.addEventListener('change',renderStudioMonthlyInspector));
    E.studioInspectorSwap?.addEventListener('click',()=>{const a=E.studioInspectorMonthA.value;E.studioInspectorMonthA.value=E.studioInspectorMonthB.value;E.studioInspectorMonthB.value=a;renderStudioMonthlyInspector();});
    E.studioInspectorExport?.addEventListener('click',exportStudioMonthlyInspectorCsv);
    E.studioRadarSearch?.addEventListener('input',renderStudioRadar);
    E.studioRadarScenario?.addEventListener('change',renderStudioRadar);
    E.studioRadarExportXlsx?.addEventListener('click',exportStudioRadarXlsx);
    E.studioRadarExportPdf?.addEventListener('click',exportStudioRadarPdf);
    E.studioRadarRows?.addEventListener('click',(event)=>{const btn=event.target.closest('[data-studio-audit]');if(!btn)return;E.studioInspectorService.value=btn.dataset.studioAudit;renderStudioMonthlyInspector();E.studioMonthlyInspector?.scrollIntoView({behavior:'smooth',block:'start'});});
    E.consumptionStudioBudgetStatusFilter?.addEventListener('change', renderConsumptionStudioBudgetControl);
    E.consumptionStudioCustomPicker?.addEventListener('click', handleConsumptionStudioCustomPickerClick);
    E.consumptionStudioCustomPicker?.addEventListener('change', handleConsumptionStudioCustomPickerChange);
    E.consumptionStudioServiceSearch?.addEventListener('input', renderConsumptionStudioCustomPicker);
    E.consumptionStudioMaterialSearch?.addEventListener('input', renderConsumptionStudioCustomPicker);
    E.consumptionStudioCustomClose?.addEventListener('click', () => E.consumptionStudioCustomPicker?.classList.add('d-none'));
    E.consumptionStudioSelections?.addEventListener('click', (event) => {if(event.target.closest('[data-studio-open-picker]')){E.consumptionStudioCustomPicker?.classList.remove('d-none');renderConsumptionStudioCustomPicker();}});
    E.refreshConsumptionButton.addEventListener('click', () => loadConsumptionReport(true));
    E.exportConsumptionButton.addEventListener('click', exportConsumptionCsv);
    E.exportConsumptionXlsxButton?.addEventListener('click', exportConsumptionXlsx);
    E.exportConsumptionPdfButton?.addEventListener('click', exportConsumptionPdf);
    E.adminConsumption.addEventListener('click', handleConsumptionInsightClick);
    E.consumptionAuditModal.addEventListener('click', handleConsumptionInsightClick);
    E.consumptionAuditCsv.addEventListener('click', exportConsumptionAuditCsv);
    E.consumptionServiceHistoryModal.addEventListener('click', handleConsumptionInsightClick);
    E.consumptionProductHistoryModal.addEventListener('click', handleConsumptionInsightClick);
    E.consumptionServiceHistoryMonths.addEventListener('change', loadConsumptionServiceHistory);
    E.consumptionProductHistoryMonths.addEventListener('change', loadConsumptionProductHistory);
    E.consumptionProductHistoryService.addEventListener('change', () => { S.consumptionProductHistoryServiceId = E.consumptionProductHistoryService.value || ''; loadConsumptionProductHistory(); });
    E.materialsSearch.addEventListener('input', renderMaterials);
    E.materialsStatusFilter.addEventListener('change', renderMaterials);
    E.adminServiceSearch.addEventListener('input', renderServices);
    E.historyTypeFilter.addEventListener('change', renderHistory);
    E.historySearch.addEventListener('input', renderHistory);

    E.addMaterialButton.addEventListener('click', () => openMaterial());
    E.importPricesButton.addEventListener('click', openPriceImport);
    E.priceImportFile.addEventListener('change', handlePriceImportFile);
    E.priceImportSheet.addEventListener('change', handlePriceImportSheetChange);
    E.priceImportHeaderRow.addEventListener('input', handlePriceImportHeaderChange);
    E.priceImportSkuColumn.addEventListener('change', renderPriceImportPreview);
    E.priceImportPriceColumn.addEventListener('change', renderPriceImportPreview);
    E.priceImportDescriptionColumn.addEventListener('change', renderPriceImportPreview);
    E.priceImportAnalyzeButton.addEventListener('click', analyzePriceImport);
    E.priceImportResetButton.addEventListener('click', resetPriceImport);
    E.priceImportResultFilter.addEventListener('change', handlePriceImportFilterChange);
    E.priceImportSearch.addEventListener('input', handlePriceImportSearch);
    E.priceImportSelectAll.addEventListener('change', toggleVisiblePriceImportSelections);
    E.priceImportResultsBody.addEventListener('change', handlePriceImportResultChange);
    E.priceImportResultsBody.addEventListener('click', handlePriceImportResultClick);
    E.priceImportApplyButton.addEventListener('click', applySelectedPriceUpdates);
    E.priceImportModal.addEventListener('hidden.bs.modal', () => hidePriceImportError());
    E.importBillingButton.addEventListener('click', openBillingImport);
    E.billingImportFile.addEventListener('change', handleBillingImportFile);
    E.billingImportSheet.addEventListener('change', handleBillingImportSheetChange);
    E.billingImportHeaderRow.addEventListener('input', handleBillingImportHeaderChange);
    E.billingImportNameColumn.addEventListener('change', renderBillingImportPreview);
    E.billingImportCuitColumn.addEventListener('change', renderBillingImportPreview);
    E.billingImportSubtotalColumn.addEventListener('change', renderBillingImportPreview);
    E.billingImportAnalyzeButton.addEventListener('click', analyzeBillingImport);
    E.billingImportResetButton.addEventListener('click', () => resetBillingImport(true));
    E.billingImportResultFilter.addEventListener('change', () => { S.billingImportFilter = E.billingImportResultFilter.value; renderBillingImportResults(); });
    E.billingImportSearch.addEventListener('input', () => { S.billingImportSearch = E.billingImportSearch.value; renderBillingImportResults(); });
    E.billingImportSelectAll.addEventListener('change', toggleVisibleBillingImportSelections);
    E.billingImportResultsBody.addEventListener('change', handleBillingImportResultChange);
    E.billingImportResultsBody.addEventListener('click', handleBillingImportResultClick);
    E.billingImportApplyButton.addEventListener('click', applySelectedBillingUpdates);
    E.billingImportApplyAllButton.addEventListener('click', applyAllBillingUpdates);
    E.billingImportModal.addEventListener('hidden.bs.modal', hideBillingImportError);
    if (E.installAppButton) E.installAppButton.addEventListener('click', installPwa);
    E.materialForm.addEventListener('submit', saveMaterial);
    E.materialImageFile.addEventListener('change', previewMaterialImage);
    E.addServiceButton.addEventListener('click', () => openService());
    E.serviceForm.addEventListener('submit', saveService);
    E.serviceBilling.addEventListener('input', renderServiceBudgetPreview);
    E.serviceBudgetPercent.addEventListener('input', renderServiceBudgetPreview);
    E.serviceCuit.addEventListener('input', renderServiceCuitWarning);
    E.serviceMaterialsSearch.addEventListener('input', renderServiceMaterials);
    E.serviceMaterialsFilter.addEventListener('change', renderServiceMaterials);
    E.serviceMaterialsList.addEventListener('change', handleServiceMaterialToggle);
    E.showAllServiceMaterialsButton.addEventListener('click', () => setAllServiceMaterialsVisible(true));
    E.hideAllServiceMaterialsButton.addEventListener('click', () => setAllServiceMaterialsVisible(false));
    E.saveServiceMaterialsButton.addEventListener('click', saveServiceMaterials);
    E.userForm.addEventListener('submit', saveUser);

    E.copyOrderButton.addEventListener('click', () => {
      const order = getSelectedOrder();
      if (order) copyText(buildOrderText(order));
    });
    E.whatsappOrderButton.addEventListener('click', () => {
      const order = getSelectedOrder();
      if (!order) return;
      window.open(`https://wa.me/?text=${encodeURIComponent(buildOrderText(order))}`, '_blank', 'noopener');
    });
    E.saveOrderStatusButton.addEventListener('click', saveSelectedOrderStatus);
    E.editOrderButton.addEventListener('click', startOrderEdit);
    E.cancelOrderEditButton.addEventListener('click', cancelOrderEdit);
    E.saveOrderChangesButton.addEventListener('click', saveOrderChanges);
    E.addOrderMaterialButton.addEventListener('click', addMaterialToOrderDraft);
    E.orderNaonPickupCheckbox.addEventListener('change', handleOrderNaonPickupChange);
    E.orderDetailModal.addEventListener('hidden.bs.modal', resetOrderEditState);

    E.appShell.addEventListener('click', handleAppClick);
    E.appShell.addEventListener('input', handleAppInput);

    // El modal de detalle está fuera de #appShell en el HTML.
    // Por eso sus controles dinámicos (+, -, cantidad manual y quitar)
    // necesitan la misma delegación de eventos dentro del propio modal.
    E.orderDetailModal.addEventListener('click', handleAppClick);
    E.orderDetailModal.addEventListener('input', handleAppInput);

    document.querySelectorAll('[data-admin-tab]').forEach((button) => {
      button.addEventListener('click', () => switchTab(button.dataset.adminTab));
    });
  }

  function showLoginGate() {
    E.loadingScreen.classList.add('d-none');
    E.passwordResetView.classList.add('d-none');
    E.authView.classList.add('d-none');
    E.appShell.classList.add('d-none');
    E.loginGateView.classList.remove('d-none');
    hideAccessLoginError();
    hideAccessLoginSuccess();
    setTimeout(() => E.accessLoginEmail?.focus(), 150);
  }

  function showPasswordResetView() {
    E.loadingScreen.classList.add('d-none');
    E.loginGateView.classList.add('d-none');
    E.passwordResetView.classList.add('d-none');
    E.authView.classList.add('d-none');
    E.appShell.classList.add('d-none');
    E.passwordResetView.classList.remove('d-none');
    E.passwordResetError.classList.add('d-none');
    E.passwordResetError.textContent = '';
    E.newPassword.value = '';
    E.confirmNewPassword.value = '';
    setTimeout(() => E.newPassword.focus(), 150);
  }

  function passwordRecoveryRedirectUrl() {
    return `${window.location.origin}${window.location.pathname}`;
  }

  async function sendPasswordRecovery() {
    hideAccessLoginError();
    hideAccessLoginSuccess();
    const email = E.accessLoginEmail.value.trim();
    if (!email) {
      showAccessLoginError('Ingresá el correo del usuario para enviar el enlace de recuperación.');
      E.accessLoginEmail.focus();
      return;
    }

    buttonBusy(E.forgotPasswordButton, true, 'Enviando enlace...');
    try {
      const { error } = await S.sb.auth.resetPasswordForEmail(email, {
        redirectTo: passwordRecoveryRedirectUrl()
      });
      if (error) throw error;
      showAccessLoginSuccess('Si el correo está registrado, recibirá un enlace para cambiar la contraseña. Revisá también la carpeta de spam.');
    } catch (error) {
      console.error(error);
      showAccessLoginError(error.message || 'No se pudo enviar el enlace de recuperación.');
    } finally {
      buttonBusy(E.forgotPasswordButton, false);
    }
  }

  async function updateRecoveredPassword(event) {
    event.preventDefault();
    E.passwordResetError.classList.add('d-none');
    E.passwordResetError.textContent = '';

    const password = E.newPassword.value;
    const confirmation = E.confirmNewPassword.value;
    if (password.length < 8) {
      E.passwordResetError.textContent = 'La contraseña debe tener como mínimo 8 caracteres.';
      E.passwordResetError.classList.remove('d-none');
      return;
    }
    if (password !== confirmation) {
      E.passwordResetError.textContent = 'Las contraseñas no coinciden.';
      E.passwordResetError.classList.remove('d-none');
      return;
    }

    buttonBusy(E.passwordResetButton, true, 'Guardando...');
    try {
      const { error } = await S.sb.auth.updateUser({ password });
      if (error) throw error;
      S.passwordRecovery = false;
      await S.sb.auth.signOut();
      resetSessionState();
      showLoginGate();
      setTimeout(() => showAccessLoginSuccess('Contraseña actualizada. Ya podés ingresar con la nueva contraseña.'), 50);
      window.history.replaceState({}, document.title, passwordRecoveryRedirectUrl());
    } catch (error) {
      console.error(error);
      E.passwordResetError.textContent = error.message || 'No se pudo actualizar la contraseña. Solicitá un nuevo enlace e intentá nuevamente.';
      E.passwordResetError.classList.remove('d-none');
    } finally {
      buttonBusy(E.passwordResetButton, false);
    }
  }

  async function accessLogin(event) {
    event.preventDefault();
    hideAccessLoginError();
    hideAccessLoginSuccess();
    buttonBusy(E.accessLoginButton, true, 'Ingresando...');
    try {
      const { data, error } = await S.sb.auth.signInWithPassword({
        email: E.accessLoginEmail.value.trim(),
        password: E.accessLoginPassword.value
      });
      if (error) throw error;
      await routeAuthenticatedSession(data.session);
      E.accessLoginPassword.value = '';
    } catch (error) {
      console.error(error);
      showAccessLoginError(error.message === 'Invalid login credentials'
        ? 'Correo o contraseña incorrectos.'
        : (error.message || 'No se pudo iniciar sesión.'));
    } finally {
      buttonBusy(E.accessLoginButton, false);
    }
  }

  async function routeAuthenticatedSession(session) {
    if (!session?.user?.id) throw new Error('La sesión no es válida.');
    showLoading();
    try {
      const { data: profile, error } = await S.sb.from('profiles').select('*').eq('id', session.user.id).single();
      if (error || !profile) throw new Error('El usuario no tiene un perfil habilitado. Revisalo en Administración → Usuarios.');
      if (!['admin', 'supplier', 'operator'].includes(profile.role)) throw new Error('El usuario no tiene un rol válido para ingresar.');

      S.session = session;
      S.profile = profile;
      E.loginGateView.classList.add('d-none');

      if (['admin', 'supplier'].includes(profile.role)) {
        S.mode = 'admin';
        await refreshAdmin(false);
        setupRealtime();
        showAdminApp();
        return;
      }

      S.mode = 'operator';
      S.orderReporterName = '';
      await loadPublicData();
      showPublicEntry();
    } catch (error) {
      console.error(error);
      await S.sb.auth.signOut();
      resetSessionState();
      showLoginGate();
      showAccessLoginError(error.message || 'No se pudo abrir la aplicación.');
      throw error;
    } finally {
      E.loadingScreen.classList.add('d-none');
    }
  }

  function authenticatedReporterName() {
    const profileName = String(S.profile?.full_name || '').trim();
    if (profileName) return profileName.slice(0, 100);
    const email = String(S.profile?.email || S.session?.user?.email || '').trim();
    return email ? email.split('@')[0].slice(0, 100) : 'Supervisor';
  }

  async function loadPublicData() {
    const { data, error } = await S.sb.rpc('supervisor_order_bootstrap');
    if (error) throw error;
    const payload = typeof data === 'string' ? JSON.parse(data) : (data || {});
    S.services = Array.isArray(payload.services) ? payload.services : [];
    S.materials = Array.isArray(payload.materials) ? payload.materials : [];
    S.serviceMaterialExclusions = Array.isArray(payload.hidden_materials) ? payload.hidden_materials : [];
    populatePublicServiceSelect();
    populateOperatorCategories();
  }

  function showPublicEntry() {
    if (!S.session || S.profile?.role !== 'operator') {
      showLoginGate();
      return;
    }
    E.loadingScreen.classList.add('d-none');
    E.loginGateView.classList.add('d-none');
    E.passwordResetView.classList.add('d-none');
    E.appShell.classList.add('d-none');
    E.authView.classList.remove('d-none');
    E.publicReporterName.readOnly = false;
    E.publicReporterName.value = S.orderReporterName || '';
    populatePublicServiceSelect();
    hidePublicServiceSuggestions();
  }

  function activePublicServices() {
    return S.services
      .filter((item) => item.active !== false)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es'));
  }

  function publicServiceHaystack(service) {
    return normalize(`${service.name || ''} ${service.address || ''} ${service.zone || ''} ${service.frequency || ''} ${service.description || ''}`);
  }

  function populatePublicServiceSelect() {
    const active = activePublicServices();
    const remembered = localStorage.getItem('pedidosCleanItService') || '';
    const current = E.publicServiceSelect.value || remembered;
    E.publicServiceSelect.innerHTML = '<option value="">Seleccionar servicio...</option>' + active
      .map((item) => `<option value="${ea(item.id)}">${eh(item.name)}</option>`)
      .join('');
    if (active.some((item) => item.id === current)) E.publicServiceSelect.value = current;
    E.publicStartButton.disabled = !configured || active.length === 0;
    if (configured && active.length === 0) showEntryError('No hay servicios activos cargados.');
  }

  function matchingPublicServices(rawQuery) {
    const query = normalize(rawQuery);
    const active = activePublicServices();
    if (!query) return active.slice(0, 8);
    return active.filter((service) => publicServiceHaystack(service).includes(query)).slice(0, 12);
  }

  function renderPublicServiceSuggestions(rawQuery, force = false) {
    const query = String(rawQuery || '').trim();
    const matches = matchingPublicServices(query);
    if (!force && !query) {
      hidePublicServiceSuggestions();
      return;
    }

    E.publicServiceSuggestions.innerHTML = matches.length
      ? matches.map((service) => `
          <button class="service-search-option" type="button" role="option" data-public-service-id="${ea(service.id)}">
            <span class="service-search-option-icon"><i class="bi bi-building"></i></span>
            <span class="service-search-option-copy">
              <strong>${eh(service.name || 'Servicio')}</strong>
              <small>${eh([service.address, service.zone].filter(Boolean).join(' · ') || 'Sin dirección informada')}</small>
            </span>
            <i class="bi bi-chevron-right service-search-option-arrow"></i>
          </button>`).join('')
      : '<div class="service-search-empty"><i class="bi bi-search"></i><span>No se encontraron servicios con ese criterio.</span></div>';
    E.publicServiceSuggestions.classList.remove('d-none');
  }

  function hidePublicServiceSuggestions() {
    E.publicServiceSuggestions.classList.add('d-none');
  }

  function selectPublicService(serviceId) {
    const service = activePublicServices().find((item) => item.id === serviceId);
    if (!service) return;
    E.publicServiceSelect.value = service.id;
    E.publicServiceSearch.value = service.name || '';
    hidePublicServiceSuggestions();
    hideEntryError();
  }

  function handlePublicServiceSearch() {
    const query = E.publicServiceSearch.value;
    const selected = activePublicServices().find((item) => item.id === E.publicServiceSelect.value);
    if (selected && normalize(selected.name) !== normalize(query)) E.publicServiceSelect.value = '';
    renderPublicServiceSuggestions(query, true);
  }

  function handlePublicServiceSearchKeydown(event) {
    if (event.key === 'Escape') {
      hidePublicServiceSuggestions();
      return;
    }
    if (event.key === 'ArrowDown') {
      const first = E.publicServiceSuggestions.querySelector('[data-public-service-id]');
      if (first) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key === 'Enter') {
      const first = E.publicServiceSuggestions.querySelector('[data-public-service-id]');
      if (first && !E.publicServiceSuggestions.classList.contains('d-none')) {
        event.preventDefault();
        selectPublicService(first.dataset.publicServiceId);
      }
    }
  }

  function handlePublicServiceSuggestionClick(event) {
    const button = event.target.closest('[data-public-service-id]');
    if (!button) return;
    selectPublicService(button.dataset.publicServiceId);
  }

  function handlePublicServiceSelectChange() {
    const service = activePublicServices().find((item) => item.id === E.publicServiceSelect.value);
    E.publicServiceSearch.value = service?.name || '';
    hidePublicServiceSuggestions();
    hideEntryError();
  }

  function populateOperatorCategories() {
    const current = E.operatorCategory?.value || '';
    const source = S.publicServiceId ? visibleMaterialsForService(S.publicServiceId) : S.materials.filter((m) => m.active !== false);
    const categories = [...new Set(source.map((m) => m.category).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'es'));
    E.operatorCategory.innerHTML = '<option value="">Todas las categorías</option>' + categories
      .map((category) => `<option value="${ea(category)}">${eh(category)}</option>`)
      .join('');
    if (categories.includes(current)) E.operatorCategory.value = current;
  }

  async function startPublicOrder(event) {
    event.preventDefault();
    hideEntryError();

    const serviceId = E.publicServiceSelect.value;
    const reporter = E.publicReporterName.value.trim();

    if (!serviceId) {
      showEntryError('Seleccioná el servicio para el que vas a hacer el pedido.');
      return;
    }
    if (reporter.length < 2) {
      showEntryError('Ingresá el nombre y apellido del operario responsable.');
      E.publicReporterName.focus();
      return;
    }

    localStorage.setItem('pedidosCleanItService', serviceId);
    S.publicServiceId = serviceId;
    S.orderReporterName = reporter;
    S.draft.clear();
    S.extras = [];
    S.lastBudgetStatus = null;
    E.operatorPriority.value = 'normal';
    E.operatorNotes.value = '';
    E.operatorSearch.value = '';
    E.operatorCategory.value = '';
    populateOperatorCategories();

    showOperatorApp();
  }

  function showOperatorApp() {
    S.mode = 'operator';
    E.loginGateView.classList.add('d-none');
    E.passwordResetView.classList.add('d-none');
    E.authView.classList.add('d-none');
    E.appShell.classList.remove('d-none');
    E.adminView.classList.add('d-none');
    E.operatorView.classList.remove('d-none');
    E.adminMenuButton.classList.add('d-none');
    E.switchServiceButton.classList.remove('d-none');
    E.headerAdminLoginButton.classList.add('d-none');
    E.logoutButton.classList.remove('d-none');
    E.headerUserChip.classList.remove('d-none');
    E.headerUserName.textContent = authenticatedReporterName();
    E.headerUserRole.textContent = 'Supervisor';
    E.appSubtitle.textContent = 'Pedido de insumos';
    renderOperator();
  }

  function renderOperator() {
    const service = currentService();
    const hasService = Boolean(service);
    E.operatorNoService.classList.toggle('d-none', hasService);
    E.operatorContent.classList.toggle('d-none', !hasService);
    E.operatorSaveBar.classList.toggle('d-none', !hasService);
    if (!service) return;

    E.operatorServiceName.textContent = service.name || 'Servicio';
    E.operatorServiceAddress.textContent = service.address || 'Dirección no informada';
    E.operatorReporter.textContent = S.orderReporterName || 'Operario no informado';
    const frequency = String(service.frequency || '').trim();
    E.operatorServiceDescription.classList.toggle('d-none', !frequency);
    E.operatorServiceDescription.querySelector('span').textContent = frequency;
    renderOperatorMetrics();
    renderOperatorGrid();
  }

  function renderOperatorMetrics() {
    const metrics = cartMetrics();
    const previousStatus = S.lastBudgetStatus;
    S.lastBudgetStatus = metrics.status;

    E.operatorSelectedCount.textContent = String(metrics.totalItems);
    E.operatorUnitsCount.textContent = formatQty(metrics.totalUnits);
    E.operatorCustomCount.textContent = String(S.extras.length);
    E.operatorCartTotal.textContent = formatCurrency(metrics.totalAmount);
    E.operatorSaveTotal.textContent = formatCurrency(metrics.totalAmount);
    E.operatorPriorityLabel.textContent = PRIORITY_LABELS[E.operatorPriority.value] || 'Normal';
    E.operatorDraftCount.textContent = `${metrics.totalItems} ${metrics.totalItems === 1 ? 'insumo seleccionado' : 'insumos seleccionados'}`;
    E.operatorSaveButton.disabled = metrics.totalItems === 0;

    E.operatorBudgetFive.textContent = formatCurrency(metrics.fiveAmount);
    E.operatorBudgetLimit.textContent = formatCurrency(metrics.limitAmount);
    E.operatorBudgetSeven.textContent = formatCurrency(metrics.sevenAmount);
    E.operatorBudgetLimitLabel.textContent = `Límite ${formatPercent(metrics.limitPercent)}`;
    E.operatorBudgetDescription.textContent = metrics.billing > 0
      ? `Facturación mensual: ${formatCurrency(metrics.billing)}. El límite operativo está configurado en ${formatPercent(metrics.limitPercent)}.`
      : 'Administración todavía no configuró la facturación mensual de este servicio.';

    const usageText = metrics.limitAmount > 0
      ? `${formatPercent(metrics.usagePercent)} del límite utilizado · Disponible: ${formatCurrency(Math.max(0, metrics.limitAmount - metrics.totalAmount))}`
      : 'Sin facturación configurada';
    E.operatorBudgetUsage.textContent = usageText;
    E.operatorBudgetProgress.style.width = `${Math.min(100, Math.max(0, metrics.usagePercent))}%`;
    E.operatorBudgetProgress.className = `progress-bar ${metrics.status === 'sobre_7' ? 'bg-danger' : (metrics.status === 'sobre_limite' ? 'bg-warning' : 'bg-primary')}`;
    E.operatorBudgetPanel.classList.remove('budget-status-dentro','budget-status-warning','budget-status-danger','budget-status-unconfigured');
    E.operatorBudgetPanel.classList.add(metrics.status === 'sobre_7' ? 'budget-status-danger' : (metrics.status === 'sobre_limite' ? 'budget-status-warning' : (metrics.status === 'sin_configurar' ? 'budget-status-unconfigured' : 'budget-status-dentro')));

    let alertClass = '';
    let alertHtml = '';
    if (metrics.status === 'sobre_7') {
      alertClass = 'alert-danger';
      alertHtml = `<strong>Alerta crítica:</strong> el pedido supera el 7% de la facturación por ${eh(formatCurrency(metrics.totalAmount - metrics.sevenAmount))}. Podés enviarlo, pero quedará registrado como excepción.`;
    } else if (metrics.status === 'sobre_limite') {
      alertClass = 'alert-warning';
      alertHtml = `<strong>Tope superado:</strong> el pedido excede el límite de ${eh(formatPercent(metrics.limitPercent))} por ${eh(formatCurrency(metrics.totalAmount - metrics.limitAmount))}. Podés continuar de manera excepcional.`;
    } else if (metrics.unpricedCount > 0) {
      alertClass = 'alert-warning';
      alertHtml = `<strong>Total incompleto:</strong> hay ${metrics.unpricedCount} ${metrics.unpricedCount === 1 ? 'insumo seleccionado sin precio' : 'insumos seleccionados sin precio'}. El valor del carrito puede estar subestimado.`;
    } else if (metrics.status === 'sin_configurar') {
      alertClass = 'alert-info';
      alertHtml = '<strong>Sin tope calculado:</strong> cargá la facturación mensual desde Administración → Servicios.';
    }

    E.operatorBudgetAlert.className = `alert mt-3 mb-0 ${alertHtml ? alertClass : 'd-none'}`;
    E.operatorBudgetAlert.innerHTML = alertHtml;

    if (previousStatus && previousStatus !== metrics.status) {
      if (metrics.status === 'sobre_7') toast('Alerta: el pedido superó el 7% de la facturación.', 'error');
      else if (metrics.status === 'sobre_limite') toast(`El pedido superó el límite de ${formatPercent(metrics.limitPercent)}.`, 'info');
    }
  }

  function renderOperatorGrid() {
    const query = normalize(E.operatorSearch.value);
    const category = E.operatorCategory.value;
    const materials = visibleMaterialsForService(S.publicServiceId)
      .filter((item) => !category || item.category === category)
      .filter((item) => !query || normalize(`${item.name} ${item.sku || ''} ${item.category} ${item.detail || ''}`).includes(query))
      .sort(materialSort);

    const materialCards = materials.map(renderMaterialCard).join('');
    const extraCards = S.extras.map(renderExtraCard).join('');

    E.operatorInventoryGrid.innerHTML = materialCards + extraCards || '<div class="empty-inline">No hay insumos que coincidan con el filtro.</div>';
  }

  function renderMaterialCard(material) {
    const qty = number(S.draft.get(material.id));
    const selected = qty > 0;
    const unitPrice = number(material.unit_price);
    return `
      <article class="material-card ${selected ? 'is-selected' : ''}" data-material-card="${ea(material.id)}">
        <div class="material-image-wrap">
          <img class="material-image" src="${ea(material.image_url || 'assets/materials/default.svg')}" alt="${ea(material.name)}" loading="lazy" onerror="this.src='assets/materials/default.svg'">
          <span class="material-status ${selected ? 'selected' : 'idle'}">${selected ? `${formatQty(qty)} pedido` : 'Sin pedir'}</span>
        </div>
        <div class="material-body">
          <div class="material-category">${eh(material.category || 'General')}</div>
          <div class="material-name">${eh(material.name)}</div>
          <div class="material-detail">${eh(material.detail || material.unit || '')}</div>
          <div class="material-commercial"><span>${eh(material.sku || 'Sin SKU')}</span><strong>${unitPrice > 0 ? eh(formatCurrency(unitPrice)) : 'Precio pendiente'}</strong></div>
          <div class="stock-control">
            <button class="btn btn-outline-secondary" type="button" data-qty-action="minus" data-material-id="${ea(material.id)}" aria-label="Restar"><i class="bi bi-dash-lg"></i></button>
            <input class="form-control stock-input" type="number" min="0" max="999" step="0.01" inputmode="decimal" value="${ea(formatInputQty(qty))}" data-qty-input data-material-id="${ea(material.id)}" aria-label="Cantidad de ${ea(material.name)}">
            <button class="btn btn-outline-primary" type="button" data-qty-action="plus" data-material-id="${ea(material.id)}" aria-label="Sumar"><i class="bi bi-plus-lg"></i></button>
          </div>
          <div class="stock-unit">${eh(material.unit || 'unidad')}</div>
          <div class="material-line-total">${selected ? `Subtotal: ${eh(formatCurrency(qty * unitPrice))}` : 'Subtotal: $ 0'}</div>
          <div class="threshold-note">Sugerido habitual: ${eh(formatQty(material.suggested_quantity || 1))}</div>
        </div>
      </article>`;
  }

  function renderExtraCard(item, index) {
    return `
      <article class="material-card extra-material-card is-selected" data-extra-card="${index}">
        <div class="material-image-wrap">
          <img class="material-image" src="assets/materials/default.svg" alt="${ea(item.name)}">
          <span class="extra-material-badge">No listado</span>
          <span class="material-status selected">${formatQty(item.quantity)} pedido</span>
        </div>
        <div class="material-body">
          <div class="material-category">Excepción</div>
          <div class="material-name">${eh(item.name)}</div>
          <div class="material-detail">${eh(item.notes || item.unit)}</div>
          <div class="material-commercial"><span>${eh(item.sku || 'Sin SKU')}</span><strong>${number(item.unitPrice) > 0 ? eh(formatCurrency(item.unitPrice)) : 'Precio pendiente'}</strong></div>
          <div class="stock-control">
            <button class="btn btn-outline-secondary" type="button" data-extra-action="minus" data-extra-index="${index}" aria-label="Restar"><i class="bi bi-dash-lg"></i></button>
            <input class="form-control stock-input" type="number" min="0.01" max="999" step="0.01" value="${ea(formatInputQty(item.quantity))}" data-extra-input data-extra-index="${index}">
            <button class="btn btn-outline-primary" type="button" data-extra-action="plus" data-extra-index="${index}" aria-label="Sumar"><i class="bi bi-plus-lg"></i></button>
          </div>
          <div class="stock-unit">${eh(item.unit)}</div>
          <div class="material-line-total">Subtotal: ${eh(formatCurrency(number(item.quantity) * number(item.unitPrice)))}</div>
          <div class="custom-card-actions"><button class="btn btn-outline-danger btn-sm" type="button" data-custom-remove="${index}"><i class="bi bi-trash3 me-1"></i>Quitar</button></div>
        </div>
      </article>`;
  }

  function handleAppClick(event) {
    const billingReferenceButton = event.target.closest('[data-order-billing-reference]');
    if (billingReferenceButton) {
      setOrderBillingReference(
        billingReferenceButton.dataset.orderBillingId,
        billingReferenceButton.dataset.orderBillingReference,
        billingReferenceButton
      );
      return;
    }

    const orderEditQtyButton = event.target.closest('[data-order-edit-action]');
    if (orderEditQtyButton) {
      changeOrderEditQty(orderEditQtyButton.dataset.orderEditKey, orderEditQtyButton.dataset.orderEditAction === 'plus' ? 1 : -1);
      return;
    }

    const orderEditRemoveButton = event.target.closest('[data-order-edit-remove]');
    if (orderEditRemoveButton) {
      removeOrderEditItem(orderEditRemoveButton.dataset.orderEditRemove);
      return;
    }

    const qtyButton = event.target.closest('[data-qty-action]');
    if (qtyButton) {
      changeMaterialQty(qtyButton.dataset.materialId, qtyButton.dataset.qtyAction === 'plus' ? 1 : -1);
      return;
    }

    const extraButton = event.target.closest('[data-extra-action]');
    if (extraButton) {
      changeExtraQty(Number(extraButton.dataset.extraIndex), extraButton.dataset.extraAction === 'plus' ? 1 : -1);
      return;
    }

    const removeExtra = event.target.closest('[data-custom-remove]');
    if (removeExtra) {
      S.extras.splice(Number(removeExtra.dataset.customRemove), 1);
      renderOperatorMetrics();
      renderOperatorGrid();
      return;
    }

    const goTab = event.target.closest('[data-go-tab]');
    if (goTab) {
      switchTab(goTab.dataset.goTab);
      return;
    }

    const openOrderButton = event.target.closest('[data-order-open]');
    if (openOrderButton) {
      openOrder(openOrderButton.dataset.orderOpen);
      return;
    }

    const copyOrderButton = event.target.closest('[data-order-copy]');
    if (copyOrderButton) {
      const order = S.orders.find((item) => item.id === copyOrderButton.dataset.orderCopy);
      if (order) copyText(buildOrderText(order));
      return;
    }

    const deleteOrderButton = event.target.closest('[data-order-delete]');
    if (deleteOrderButton) {
      deleteOrder(deleteOrderButton.dataset.orderDelete);
      return;
    }

    const openInvoiceButton = event.target.closest('[data-invoice-open]');
    if (openInvoiceButton) {
      openInvoice(openInvoiceButton.dataset.invoiceOpen);
      return;
    }

    const deleteInvoiceButton = event.target.closest('[data-invoice-delete]');
    if (deleteInvoiceButton) {
      deleteInvoice(deleteInvoiceButton.dataset.invoiceDelete);
      return;
    }

    const editMaterialButton = event.target.closest('[data-edit-material]');
    if (editMaterialButton) {
      openMaterial(editMaterialButton.dataset.editMaterial);
      return;
    }

    const toggleMaterialButton = event.target.closest('[data-toggle-material]');
    if (toggleMaterialButton) {
      toggleMaterial(toggleMaterialButton.dataset.toggleMaterial);
      return;
    }

    const deleteMaterialButton = event.target.closest('[data-delete-material]');
    if (deleteMaterialButton) {
      deleteMaterial(deleteMaterialButton.dataset.deleteMaterial);
      return;
    }

    const configureServiceMaterialsButton = event.target.closest('[data-configure-service-materials]');
    if (configureServiceMaterialsButton) {
      openServiceMaterials(configureServiceMaterialsButton.dataset.configureServiceMaterials);
      return;
    }

    const editServiceButton = event.target.closest('[data-edit-service]');
    if (editServiceButton) {
      openService(editServiceButton.dataset.editService);
      return;
    }

    const toggleServiceButton = event.target.closest('[data-toggle-service]');
    if (toggleServiceButton) {
      toggleService(toggleServiceButton.dataset.toggleService);
      return;
    }

    const deleteServiceButton = event.target.closest('[data-delete-service]');
    if (deleteServiceButton) {
      deleteService(deleteServiceButton.dataset.deleteService);
      return;
    }

    const consumptionHistoryButton = event.target.closest('[data-consumption-history]');
    if (consumptionHistoryButton) {
      openConsumptionHistory(consumptionHistoryButton.dataset.consumptionService, consumptionHistoryButton.dataset.consumptionHistory);
      return;
    }

    const editUserButton = event.target.closest('[data-edit-user]');
    if (editUserButton) openUser(editUserButton.dataset.editUser);
  }

  function handleAppInput(event) {
    const orderEditInput = event.target.closest('[data-order-edit-input]');
    if (orderEditInput) {
      updateOrderEditInput(orderEditInput);
      return;
    }

    const materialInput = event.target.closest('[data-qty-input]');
    if (materialInput) {
      const materialId = materialInput.dataset.materialId;
      const qty = clampQty(materialInput.value, 0);
      if (qty > 0) S.draft.set(materialId, qty);
      else S.draft.delete(materialId);
      renderOperatorMetrics();
      updateMaterialCardState(materialInput.closest('.material-card'), qty, materialId);
      return;
    }

    const extraInput = event.target.closest('[data-extra-input]');
    if (extraInput) {
      const index = Number(extraInput.dataset.extraIndex);
      if (!S.extras[index]) return;
      const qty = clampQty(extraInput.value, 0.01);
      S.extras[index].quantity = qty;
      renderOperatorMetrics();
      const card = extraInput.closest('.material-card');
      const badge = card?.querySelector('.material-status');
      if (badge) badge.textContent = `${formatQty(qty)} pedido`;
      const line = card?.querySelector('.material-line-total');
      if (line) line.textContent = `Subtotal: ${formatCurrency(qty * number(S.extras[index].unitPrice))}`;
    }
  }

  function updateMaterialCardState(card, qty, materialId) {
    if (!card) return;
    const selected = qty > 0;
    card.classList.toggle('is-selected', selected);
    const badge = card.querySelector('.material-status');
    if (badge) {
      badge.classList.toggle('selected', selected);
      badge.classList.toggle('idle', !selected);
      badge.textContent = selected ? `${formatQty(qty)} pedido` : 'Sin pedir';
    }
    const material = S.materials.find((item) => item.id === materialId);
    const line = card.querySelector('.material-line-total');
    if (line) line.textContent = `Subtotal: ${formatCurrency(qty * number(material?.unit_price))}`;
  }

  function changeMaterialQty(materialId, delta) {
    const next = Math.max(0, number(S.draft.get(materialId)) + delta);
    setMaterialQty(materialId, next);
  }

  function setMaterialQty(materialId, value) {
    const qty = clampQty(value, 0);
    if (qty > 0) S.draft.set(materialId, qty);
    else S.draft.delete(materialId);
    renderOperatorMetrics();
    renderOperatorGrid();
  }

  function changeExtraQty(index, delta) {
    if (!S.extras[index]) return;
    S.extras[index].quantity = Math.max(0.01, number(S.extras[index].quantity) + delta);
    renderOperatorMetrics();
    renderOperatorGrid();
  }

  function openExtraMaterial() {
    E.extraMaterialForm.reset();
    E.extraQuantity.value = '1';
    E.extraUnit.value = 'unidad';
    E.extraUnitPrice.value = '0';
    M.extraMaterial.show();
    setTimeout(() => E.extraName.focus(), 250);
  }

  function addExtraMaterial(event) {
    event.preventDefault();
    const name = E.extraName.value.trim();
    const sku = E.extraSku.value.trim();
    const unitPrice = clampMoney(E.extraUnitPrice.value);
    const quantity = clampQty(E.extraQuantity.value, 0.01);
    const unit = E.extraUnit.value.trim() || 'unidad';
    const notes = E.extraNotes.value.trim();

    if (name.length < 2) {
      E.extraName.focus();
      return;
    }

    S.extras.push({ name, sku, unitPrice, quantity, unit, notes });
    M.extraMaterial.hide();
    renderOperatorMetrics();
    renderOperatorGrid();
    toast('Insumo agregado al pedido.', 'success');
  }

  async function submitOrder() {
    const service = currentService();
    const reporter = String(S.orderReporterName || '').trim();
    if (!service || reporter.length < 2) {
      toast('Falta identificar el servicio o el operario responsable.', 'error');
      return;
    }

    const metrics = cartMetrics();
    if (metrics.status === 'sobre_limite' || metrics.status === 'sobre_7' || metrics.unpricedCount > 0) {
      const warnings = [];
      if (metrics.status === 'sobre_7') warnings.push(`El pedido supera el 7% por ${formatCurrency(metrics.totalAmount - metrics.sevenAmount)}.`);
      else if (metrics.status === 'sobre_limite') warnings.push(`El pedido supera el límite de ${formatPercent(metrics.limitPercent)} por ${formatCurrency(metrics.totalAmount - metrics.limitAmount)}.`);
      if (metrics.unpricedCount > 0) warnings.push(`Hay ${metrics.unpricedCount} insumo${metrics.unpricedCount === 1 ? '' : 's'} sin precio.`);
      if (!confirm(`${warnings.join('\n')}\n\n¿Querés enviar el pedido igualmente como excepción?`)) return;
    }

    const items = [];
    S.draft.forEach((quantity, materialId) => {
      if (quantity > 0) items.push({ material_id: materialId, quantity });
    });
    S.extras.forEach((item) => {
      items.push({
        material_id: null,
        custom_name: item.name,
        sku: item.sku || null,
        unit_price: number(item.unitPrice),
        quantity: item.quantity,
        unit: item.unit,
        notes: item.notes || null
      });
    });

    if (!items.length) {
      toast('Seleccioná al menos un insumo.', 'error');
      return;
    }

    buttonBusy(E.operatorSaveButton, true, 'Enviando...');
    try {
      const { data, error } = await S.sb.rpc('supervisor_create_order', {
        p_service_id: service.id,
        p_reporter_name: reporter,
        p_priority: E.operatorPriority.value,
        p_notes: E.operatorNotes.value.trim() || null,
        p_items: items
      });
      if (error) throw error;

      const result = typeof data === 'string' ? JSON.parse(data) : data;
      const summary = `${result.item_count} ${result.item_count === 1 ? 'insumo' : 'insumos'} · ${formatQty(result.total_units)} unidades · ${formatCurrency(result.total_amount)}`;
      const budgetNote = result.budget_status === 'sobre_7'
        ? ' · Excepción: supera el 7%'
        : (result.budget_status === 'sobre_limite' ? ` · Excepción: supera el límite de ${formatPercent(result.budget_limit_percent)}` : '');
      E.successOrderCode.textContent = result.order_code;
      E.successOrderSummary.textContent = `${service.name} · ${summary}${budgetNote}`;
      S.lastSuccessText = `Pedido ${result.order_code}\nServicio: ${service.name}${service.frequency ? `\nFrecuencia: ${service.frequency}` : ''}\nOperario responsable: ${reporter}\nCargado por: ${authenticatedReporterName()}\n${summary}${budgetNote}\nFecha: ${dtf.format(new Date(result.created_at))}`;

      S.draft.clear();
      S.extras = [];
      S.lastBudgetStatus = null;
      E.operatorNotes.value = '';
      E.operatorPriority.value = 'normal';
      renderOperatorMetrics();
      renderOperatorGrid();
      M.orderSuccess.show();
    } catch (error) {
      console.error(error);
      toast(publicCreateErrorMessage(error), 'error');
    } finally {
      buttonBusy(E.operatorSaveButton, false);
    }
  }

  function startAnotherOrder() {
    M.orderSuccess.hide();
    S.publicServiceId = null;
    S.orderReporterName = '';
    E.publicReporterName.value = '';
    E.publicServiceSearch.value = '';
    E.publicServiceSelect.value = '';
    showPublicEntry();
    setTimeout(() => E.publicServiceSearch.focus(), 150);
  }

  function requestServiceSwitch() {
    const hasDraft = S.draft.size > 0 || S.extras.length > 0;
    if (hasDraft && !confirm('Hay un pedido sin enviar. ¿Querés descartarlo y cambiar de servicio?')) return;
    S.draft.clear();
    S.extras = [];
    S.publicServiceId = null;
    showPublicEntry();
  }

  async function openAdminLogin() {
    hideLoginError();
    const { data } = await S.sb.auth.getSession();
    if (data.session) {
      await handleAdminSession(data.session);
      return;
    }
    M.adminLogin.show();
    setTimeout(() => E.loginEmail.focus(), 250);
  }

  async function login(event) {
    event.preventDefault();
    hideLoginError();
    buttonBusy(E.loginButton, true, 'Ingresando...');
    try {
      const { data, error } = await S.sb.auth.signInWithPassword({
        email: E.loginEmail.value.trim(),
        password: E.loginPassword.value
      });
      if (error) throw error;
      await handleAdminSession(data.session);
      M.adminLogin.hide();
      E.loginPassword.value = '';
    } catch (error) {
      console.error(error);
      showLoginError(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : (error.message || 'No se pudo iniciar sesión.'));
    } finally {
      buttonBusy(E.loginButton, false);
    }
  }

  async function handleAdminSession(session) {
    showLoading();
    try {
      const { data: profile, error } = await S.sb.from('profiles').select('*').eq('id', session.user.id).single();
      if (error || !profile) throw new Error('El usuario no tiene perfil. Ejecutá el esquema SQL y revisá el trigger.');
      if (!['admin', 'supplier'].includes(profile.role)) throw new Error('Este acceso es exclusivo para usuarios administrativos o proveedores habilitados.');

      S.session = session;
      S.profile = profile;
      S.mode = 'admin';
      await refreshAdmin(false);
      setupRealtime();
      showAdminApp();
    } catch (error) {
      console.error(error);
      await S.sb.auth.signOut();
      showLoginError(error.message || 'No se pudo abrir la administración.');
      M.adminLogin.show();
    } finally {
      E.loadingScreen.classList.add('d-none');
    }
  }

  async function logout(event) {
    const button = event?.currentTarget || E.logoutButton;
    buttonBusy(button, true, 'Saliendo...');
    try {
      await S.sb.auth.signOut();
    } finally {
      buttonBusy(button, false);
      resetSessionAndShowLogin();
    }
  }

  function resetSessionState() {
    teardownRealtime();
    S.session = null;
    S.profile = null;
    S.mode = 'signed-out';
    S.orders = [];
    S.orderItems = [];
    S.profiles = [];
    S.history = [];
    S.priceHistory = [];
    S.invoices = [];
    S.selectedInvoiceId = null;
    S.invoiceUploadRows = [];
    S.invoiceReadingEditMode = false;
    S.invoiceReadingDraft = [];
    S.invoiceReadingTotalDraft = '';
    S.invoiceLoadError = null;
    S.services = [];
    S.materials = [];
    S.serviceMaterialExclusions = [];
    S.consumptionRows = [];
    S.consumptionServiceRows = [];
    S.consumptionAnalyticsRows = [];
    S.consumptionOverviewRows = [];
    S.consumptionRangeRows = [];
    S.consumptionRangeServiceRows = [];
    S.consumptionRangeMonthlyRows = [];
    S.consumptionLoadedKey = '';
    S.consumptionLoading = false;
    S.consumptionHistoryContext = null;
    S.consumptionStudioRows = [];
    S.consumptionStudioServiceRows = [];
    S.consumptionStudioTotalRows = [];
    S.consumptionStudioLoadedKey = '';
    S.consumptionStudioLoading = false;
    destroyConsumptionStudioCharts();
    clearPriceImportState();
    S.publicServiceId = null;
    S.orderReporterName = '';
    S.draft.clear();
    S.extras = [];
  }

  function resetSessionAndShowLogin() {
    resetSessionState();
    showLoginGate();
  }

  function showAdminApp() {
    E.loginGateView.classList.add('d-none');
    E.passwordResetView.classList.add('d-none');
    E.authView.classList.add('d-none');
    E.appShell.classList.remove('d-none');
    E.operatorView.classList.add('d-none');
    E.adminView.classList.remove('d-none');
    E.adminMenuButton.classList.remove('d-none');
    E.switchServiceButton.classList.add('d-none');
    E.headerAdminLoginButton.classList.add('d-none');
    E.logoutButton.classList.remove('d-none');
    E.headerUserChip.classList.remove('d-none');
    E.headerUserName.textContent = S.profile?.full_name || S.profile?.email || 'Administrador';
    E.headerUserRole.textContent = ROLE_LABELS[S.profile?.role] || 'Usuario';
    E.appSubtitle.textContent = isSupplier() ? 'Panel proveedor · seguimiento de pedidos' : 'Administración de pedidos';
    applyRolePermissions();
    renderAdmin();
  }

  function applyRolePermissions() {
    const allowed = new Set(allowedTabs());
    document.querySelectorAll('[data-admin-tab]').forEach((button) => {
      const tab = button.dataset.adminTab;
      const permitted = allowed.has(tab);
      button.classList.toggle('d-none', !permitted);
      if (!permitted) button.classList.remove('active');
      else button.classList.toggle('active', tab === S.tab);
    });

    if (E.historyTypeFilter) {
      const priceOption = E.historyTypeFilter.querySelector('option[value="price"]');
      if (priceOption) priceOption.disabled = !isFullAdmin();
      if (!isFullAdmin() && E.historyTypeFilter.value === 'price') E.historyTypeFilter.value = 'all';
    }

    const masterButtons = [
      E.addMaterialButton, E.importPricesButton, E.addServiceButton, E.saveMaterialButton, E.saveServiceButton,
      E.saveServiceMaterialsButton, E.showAllServiceMaterialsButton, E.hideAllServiceMaterialsButton
    ];
    masterButtons.forEach((button) => { if (button) button.disabled = !canManageMasterData(); });

    if (!allowed.has(S.tab)) S.tab = 'dashboard';
  }

  // PostgREST suele entregar como máximo 1.000 filas por consulta, incluso sin .limit().
  // Para las proyecciones necesitamos TODOS los pedidos y sus renglones.
  async function fetchAllAdminRows(table, orderColumn, ascending = true) {
    const batchSize = 1000, all = [];
    for (let offset = 0; ; offset += batchSize) {
      const { data, error } = await S.sb.from(table).select('*')
        .order(orderColumn, { ascending }).range(offset, offset + batchSize - 1);
      if (error) throw error;
      const rows = data || [];
      all.push(...rows);
      if (rows.length < batchSize) return { data: all, error: null };
      if (offset > 200000) throw new Error(`Demasiados registros en ${table}: revisá la paginación.`);
    }
  }

  async function refreshAdmin(feedback = false) {
    if (S.mode !== 'admin' || !canOperateOrders()) return;
    if (feedback) buttonBusy(E.refreshAdminButton, true, 'Actualizando...');

    try {
      const priceHistoryRequest = isFullAdmin()
        ? S.sb.from('material_price_history').select('*').order('changed_at', { ascending: false }).limit(1000)
        : Promise.resolve({ data: [], error: null });
      const invoicesRequest = isFullAdmin()
        ? S.sb.from('supplier_invoices').select('*').order('created_at', { ascending: false }).limit(1000)
        : Promise.resolve({ data: [], error: null });

      const [servicesResult, materialsResult, exclusionsResult, ordersResult, itemsResult, profilesResult, historyResult, priceHistoryResult, invoicesResult] = await Promise.all([
        S.sb.from('services').select('*').order('name'),
        S.sb.from('materials').select('*').order('category').order('sort_order').order('name'),
        S.sb.rpc('admin_get_service_material_exclusions_v3'),
        fetchAllAdminRows('orders', 'created_at', false),
        fetchAllAdminRows('order_items', 'created_at'),
        S.sb.from('profiles').select('*').order('full_name'),
        S.sb.from('order_status_history').select('*').order('changed_at', { ascending: false }).limit(500),
        priceHistoryRequest,
        invoicesRequest
      ]);

      [servicesResult, materialsResult, exclusionsResult, ordersResult, itemsResult, profilesResult, historyResult, priceHistoryResult]
        .forEach((result) => { if (result.error) throw result.error; });
      S.invoiceLoadError = invoicesResult.error || null;

      S.services = servicesResult.data || [];
      S.materials = materialsResult.data || [];
      if (!S.serviceMaterialsSaving) S.serviceMaterialExclusions = Array.isArray(exclusionsResult.data) ? exclusionsResult.data : [];
      S.orders = ordersResult.data || [];
      S.orderItems = itemsResult.data || [];
      S.profiles = profilesResult.data || [];
      S.history = historyResult.data || [];
      S.priceHistory = priceHistoryResult.data || [];
      S.invoices = invoicesResult.error ? [] : (invoicesResult.data || []);
      S.consumptionLoadedKey = '';
      S.consumptionStudioLoadedKey = '';

      populateAdminFilters();
      renderAdmin();
      if (feedback) toast('Datos actualizados.', 'success');
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudieron actualizar los datos.', 'error');
    } finally {
      if (feedback) buttonBusy(E.refreshAdminButton, false);
    }
  }

  function setupRealtime() {
    teardownRealtime();
    if (!S.sb || S.mode !== 'admin' || !canOperateOrders()) return;
    S.channel = S.sb.channel(`pedidos-admin-${S.profile.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, scheduleAdminRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, scheduleAdminRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_status_history' }, scheduleAdminRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'materials' }, scheduleAdminRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, scheduleAdminRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_material_exclusions' }, scheduleAdminRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, scheduleAdminRefresh);
    if (isFullAdmin()) {
      S.channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'material_price_history' }, scheduleAdminRefresh)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'supplier_invoices' }, scheduleAdminRefresh);
    }
    S.channel.subscribe();
  }

  function teardownRealtime() {
    if (S.channel && S.sb) S.sb.removeChannel(S.channel);
    S.channel = null;
    clearTimeout(S.refreshTimer);
  }

  function scheduleAdminRefresh() {
    if (S.serviceMaterialsSaving) return;
    clearTimeout(S.refreshTimer);
    S.refreshTimer = setTimeout(() => refreshAdmin(false), 500);
  }

  function populateAdminFilters() {
    const activeValue = E.ordersServiceFilter.value || '';
    const options = '<option value="">Todos los servicios</option>' + S.services
      .map((service) => `<option value="${ea(service.id)}">${eh(service.name)}</option>`)
      .join('');
    E.ordersServiceFilter.innerHTML = options;
    if (S.services.some((service) => service.id === activeValue)) E.ordersServiceFilter.value = activeValue;

    const activeAccountingPeriod = E.ordersAccountingFilter?.value || '';
    if (E.ordersAccountingFilter) {
      const periods = [...new Set(S.orders.map((order) => orderAccountingPeriodKey(order)).filter(Boolean))].sort().reverse();
      E.ordersAccountingFilter.innerHTML = '<option value="">Todos los meses imputados</option><option value="__none__">Sin mes asignado</option>' + periods.map((period) => `<option value="${ea(period)}">${eh(formatAccountingPeriod(period))}</option>`).join('');
      if (activeAccountingPeriod === '__none__' || periods.includes(activeAccountingPeriod)) E.ordersAccountingFilter.value = activeAccountingPeriod;
    }

    const currentConsumptionService = E.consumptionServiceFilter?.value || '';
    if (E.consumptionServiceFilter) {
      E.consumptionServiceFilter.innerHTML = options;
      if (S.services.some((service) => service.id === currentConsumptionService)) E.consumptionServiceFilter.value = currentConsumptionService;
    }

    const currentUserService = E.userService.value || '';
    E.userService.innerHTML = '<option value="">Sin asignar</option>' + S.services
      .map((service) => `<option value="${ea(service.id)}">${eh(service.name)}</option>`)
      .join('');
    if (S.services.some((service) => service.id === currentUserService)) E.userService.value = currentUserService;
  }

  function switchTab(tab) {
    if (!allowedTabs().includes(tab)) tab = 'dashboard';
    S.tab = tab;
    document.querySelectorAll('[data-admin-tab]').forEach((button) => {
      button.classList.toggle('active', button.dataset.adminTab === tab);
    });
    renderAdmin();
  }

  function renderAdmin() {
    if (S.mode !== 'admin') return;
    if (!allowedTabs().includes(S.tab)) S.tab = 'dashboard';
    applyRolePermissions();
    const panels = {
      dashboard: E.adminDashboard,
      orders: E.adminOrders,
      invoices: E.adminInvoices,
      consumption: E.adminConsumption,
      materials: E.adminMaterials,
      services: E.adminServices,
      users: E.adminUsers,
      history: E.adminHistory
    };
    Object.entries(panels).forEach(([key, panel]) => panel.classList.toggle('d-none', key !== S.tab));

    if (S.tab === 'dashboard') renderDashboard();
    if (S.tab === 'orders') renderOrders();
    if (S.tab === 'invoices') renderInvoices();
    if (S.tab === 'consumption') loadConsumptionReport(false);
    if (S.tab === 'materials') renderMaterials();
    if (S.tab === 'services') renderServices();
    if (S.tab === 'users') renderUsers();
    if (S.tab === 'history') renderHistory();
  }

  function renderDashboard() {
    const today = localDateKey(new Date());
    const open = S.orders.filter((order) => !['entregado', 'cancelado'].includes(order.status));
    E.kpiPending.textContent = String(S.orders.filter((order) => order.status === 'pendiente').length);
    E.kpiUrgent.textContent = String(open.filter((order) => order.priority === 'urgente').length);
    E.kpiToday.textContent = String(S.orders.filter((order) => localDateKey(new Date(order.created_at)) === today).length);
    E.kpiInProgress.textContent = String(S.orders.filter((order) => ['preparacion', 'enviado'].includes(order.status)).length);

    const recent = [...S.orders]
      .sort((a, b) => orderPriorityScore(b) - orderPriorityScore(a) || new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 8);

    E.dashboardRecentOrders.innerHTML = recent.map((order) => {
      const service = serviceById(order.service_id);
      return `<button class="dashboard-order-item text-start w-100" type="button" data-order-open="${ea(order.id)}">
        <div><div class="dashboard-order-title">${eh(order.order_code)} · ${eh(service?.name || 'Servicio')}</div><div class="dashboard-order-meta">${eh(order.reporter_name)} · ${dtf.format(new Date(order.created_at))} · ${order.total_items} insumos · ${formatCurrency(order.total_amount)}</div></div>
        <div class="dashboard-order-side"><span class="priority-badge ${ea(order.priority)}">${eh(PRIORITY_LABELS[order.priority] || order.priority)}</span><span class="status-badge ${ea(order.status)}">${eh(STATUS_LABELS[order.status] || order.status)}</span></div>
      </button>`;
    }).join('') || '<div class="empty-inline">Todavía no hay pedidos registrados.</div>';

    const counts = new Map();
    open.forEach((order) => counts.set(order.service_id, (counts.get(order.service_id) || 0) + 1));
    const activeServices = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    E.dashboardServices.innerHTML = activeServices.map(([serviceId, count]) => {
      const service = serviceById(serviceId);
      const urgent = open.filter((order) => order.service_id === serviceId && order.priority === 'urgente').length;
      return `<div class="priority-item ${urgent ? '' : 'low'}"><div class="priority-item-title">${eh(service?.name || 'Servicio')}</div><div class="priority-item-meta">${count} ${count === 1 ? 'pedido abierto' : 'pedidos abiertos'}${urgent ? ` · ${urgent} urgente${urgent === 1 ? '' : 's'}` : ''}</div></div>`;
    }).join('') || '<div class="empty-inline">No hay pedidos abiertos.</div>';
  }

  function filteredOrdersForView() {
    const query = normalize(E.ordersSearch.value);
    const serviceId = E.ordersServiceFilter.value;
    const status = E.ordersStatusFilter.value;
    const priority = E.ordersPriorityFilter.value;
    const accountingPeriod = E.ordersAccountingFilter?.value || '';

    return S.orders.filter((order) => {
      const service = serviceById(order.service_id);
      const haystack = normalize(`${order.order_code} ${order.reporter_name} ${service?.name || ''}`);
      return (!query || haystack.includes(query)) &&
        (!serviceId || order.service_id === serviceId) &&
        (!status || order.status === status) &&
        (!priority || order.priority === priority) &&
        (!accountingPeriod || (accountingPeriod === '__none__' ? !orderAccountingPeriodKey(order) : orderAccountingPeriodKey(order) === accountingPeriod));
    });
  }

  function renderOrders() {
    renderOrdersBillingChangeAlert();
    const existingIds = new Set(S.orders.map((order) => order.id));
    [...S.orderPdfSelected].forEach((id) => { if (!existingIds.has(id)) S.orderPdfSelected.delete(id); });
    const filtered = filteredOrdersForView();

    E.ordersTableBody.innerHTML = filtered.map((order) => {
      const service = serviceById(order.service_id);
      const selected = S.orderPdfSelected.has(order.id);
      return `<tr class="${order.priority === 'urgente' && !['entregado', 'cancelado'].includes(order.status) ? 'order-row-urgent ' : ''}${selected ? 'order-row-pdf-selected' : ''}">
        <td class="orders-pdf-check-col"><input class="form-check-input order-pdf-checkbox" type="checkbox" data-order-pdf-select="${ea(order.id)}" ${selected ? 'checked' : ''} aria-label="Seleccionar ${ea(order.order_code)}"></td>
        <td><div class="order-code">${eh(order.order_code)}</div><div class="order-date">Creado: ${dtf.format(new Date(order.created_at))}</div><div class="order-accounting-badge ${orderAccountingPeriodKey(order) ? '' : 'is-empty'}">${eh(orderAccountingPeriodKey(order) ? `Mes: ${formatAccountingPeriod(orderAccountingPeriodKey(order))}` : 'Mes: sin asignar')}</div></td>
        <td><div class="order-service">${eh(service?.name || 'Servicio eliminado')}</div><div class="table-subtitle">${eh(service?.address || '')}</div></td>
        <td>${eh(order.reporter_name)}</td>
        <td><strong>${order.total_items}</strong> insumos<div class="order-content-summary">${formatQty(order.total_units)} unidades · Subtotal ${formatCurrency(order.total_amount)}</div><div class="order-vat-summary"><span>IVA 21%: ${eh(formatCurrency(vatAmount(order.total_amount)))}</span><strong>Total c/IVA: ${eh(formatCurrency(totalWithVat(order.total_amount)))}</strong></div>${orderBillingReferenceBadge(order)}${budgetBadge(order)}${orderBudgetMiniProgress(order)}</td>
        <td><span class="priority-badge ${ea(order.priority)}">${eh(PRIORITY_LABELS[order.priority] || order.priority)}</span></td>
        <td><span class="status-badge ${ea(order.status)}">${eh(STATUS_LABELS[order.status] || order.status)}</span></td>
        <td><div class="action-group"><button class="btn btn-outline-primary" type="button" title="Ver pedido" data-order-open="${ea(order.id)}"><i class="bi bi-eye"></i></button><button class="btn btn-outline-secondary" type="button" title="Copiar" data-order-copy="${ea(order.id)}"><i class="bi bi-copy"></i></button>${isFullAdmin() ? `<button class="btn btn-outline-danger" type="button" title="Eliminar" data-order-delete="${ea(order.id)}"><i class="bi bi-trash3"></i></button>` : ''}</div></td>
      </tr>`;
    }).join('') || '<tr><td colspan="8"><div class="empty-inline">No hay pedidos que coincidan con los filtros.</div></td></tr>';

    renderOrdersPdfToolbar(filtered);
  }

  // Summary only: never writes orders, prices, billing or operational limits.
  function ordersBudgetSummaryRows(orders, mode) {
    const valid = orders.filter(order => order.status !== 'cancelado');
    const groups = new Map();
    for (const order of valid) {
      const month = orderAccountingPeriodKey(order);
      const key = mode === 'services' && month && order.service_id
        ? JSON.stringify([order.service_id, month]) : String(order.id);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(order);
    }
    return [...groups.values()].map(group => {
      const sorted = [...group].sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || String(b.id).localeCompare(String(a.id)));
      const ref = sorted[0];
      const metrics = orderBudgetMetrics(ref);
      const amount = roundMoney(group.reduce((sum, order) => sum + number(order.total_amount), 0));
      const lower = metrics.limitAmount;
      const upper = metrics.sevenAmount;
      // Keep the historical reference intact; the maximum comes from its stored amount.
      const comparable = metrics.billing > 0 && lower > 0 && upper >= lower && (mode !== 'services' || Boolean(orderAccountingPeriodKey(ref) && ref.service_id));
      const status = !comparable ? 'sin_configurar' : amount > upper ? 'sobre_7' : amount > lower ? 'sobre_limite' : 'dentro';
      return { group, ref, amount, metrics, status, lowerPct: metrics.billing > 0 ? lower / metrics.billing * 100 : null, upperPct: metrics.billing > 0 ? upper / metrics.billing * 100 : null };
    });
  }

  function renderOrdersBudgetSummary(filtered = filteredOrdersForView()) {
    const panel = document.getElementById('ordersBudgetSummary');
    if (!panel) return;
    const mode = document.getElementById('ordersBudgetMode').value;
    const selectedOnly = document.getElementById('ordersBudgetSelected').checked;
    const source = selectedOnly ? filtered.filter(o => S.orderPdfSelected.has(o.id)) : filtered;
    const rows = ordersBudgetSummaryRows(source, mode);
    const cancelled = source.filter(o => o.status === 'cancelado').length;
    const unit = mode === 'services' ? 'servicios/mes' : 'pedidos';
    const total = rows.length;
    const period = E.ordersAccountingFilter.value;
    const periodLabel = period === '__none__' ? 'Sin mes asignado' : period ? formatAccountingPeriod(period) : 'Todos los meses';
    document.getElementById('ordersBudgetScope').textContent = `${periodLabel} · ${total} ${unit} · ${selectedOnly ? 'Solo seleccionados dentro de los filtros' : 'Todos los pedidos filtrados'}${cancelled ? ` · ${cancelled} cancelados excluidos` : ''}`;
    const evaluated = rows.filter(r => r.status !== 'sin_configurar');
    const range = (key) => {
      const values = [...new Set(evaluated.map(r => formatPercent(r[key])))];
      return values.length === 1 ? values[0] : values.length > 1 ? 'variable' : 'sin datos';
    };
    const low = range('lowerPct'), high = range('upperPct');
    const categories = [
      ['dentro','Dentro del límite',`Hasta el límite operativo (${low})`,'success'],
      ['sobre_limite','En alerta',`Sobre el operativo (${low}) y hasta el máximo (${high})`,'warning'],
      ['sobre_7','Excedidos',`Por encima del máximo (${high})`,'danger'],
      ['sin_configurar','Sin datos para evaluar','Sin referencia válida o sin mes en vista por servicio','secondary']
    ];
    const share = n => total ? n / total * 100 : 0;
    const counts = Object.fromEntries(categories.map(([key]) => [key, rows.filter(r => r.status === key).length]));
    const active = S.ordersBudgetCategory || '';
    document.getElementById('ordersBudgetCards').innerHTML = categories.map(([key,title,description,color]) => `<button type="button" class="orders-budget-card is-${color}${active === key ? ' is-active' : ''}" data-orders-budget-category="${key}" aria-pressed="${active === key}"><span class="orders-budget-card-title">${eh(title)}</span><small>${eh(description)}</small><span class="orders-budget-card-value"><strong>${counts[key]}</strong><span>${eh(formatPercent(share(counts[key])))}</span></span><small>${eh(unit)} · del total</small></button>`).join('');
    document.getElementById('ordersBudgetBar').innerHTML = categories.map(([key,,,color]) => `<span class="bg-${color}" style="width:${share(counts[key])}%"></span>`).join('');
    document.getElementById('ordersBudgetNote').textContent = `Base: subtotal sin IVA. El porcentaje de cada grupo se calcula sobre el total mostrado (incluye sin datos). Igual al límite operativo cuenta dentro; igual al máximo no excede. ${mode === 'services' ? 'Se suman los pedidos filtrados de cada servicio y mes imputado; se usa la referencia del pedido más reciente de ese grupo. Los pedidos sin mes se muestran sin evaluar y por separado.' : 'Se usan los límites históricos de cada pedido, tal como en el control existente.'} Seleccioná una tarjeta para ver el detalle.`;
    const detail = document.getElementById('ordersBudgetDetails');
    detail.classList.toggle('d-none', !active);
    if (!active) { detail.innerHTML = ''; return; }
    const selectedRows = rows.filter(r => r.status === active);
    const title = categories.find(c => c[0] === active)?.[1] || '';
    detail.innerHTML = `<h3 class="section-title mb-2">${eh(title)} · ${selectedRows.length}</h3><div class="table-responsive orders-budget-detail-table"><table class="table table-sm align-middle mb-0"><thead><tr><th>Pedido / Servicio</th><th>Mes imputado</th><th>Subtotal</th><th>% facturación</th><th>Límite operativo</th><th>Máximo</th></tr></thead><tbody>${selectedRows.map(r => `<tr><td><strong>${eh(serviceById(r.ref.service_id)?.name || 'Servicio eliminado')}</strong><small class="d-block text-secondary">${eh(r.group.map(o => o.order_code || 'Pedido').join(' · '))}</small></td><td>${eh(formatAccountingPeriod(orderAccountingPeriodKey(r.ref)))}</td><td>${eh(formatCurrency(r.amount))}</td><td>${r.status === 'sin_configurar' ? '—' : eh(formatPercent(r.amount/r.metrics.billing*100))}</td><td>${r.status === 'sin_configurar' ? '—' : eh(formatPercent(r.lowerPct))}</td><td>${r.status === 'sin_configurar' ? '—' : eh(formatPercent(r.upperPct))}</td></tr>`).join('') || '<tr><td colspan="6" class="text-secondary">No hay registros en esta categoría.</td></tr>'}</tbody></table></div>`;
  }

  function renderOrdersPdfToolbar(filtered = filteredOrdersForView()) {
    renderOrdersBudgetSummary(filtered);
    if (!E.ordersPdfToolbar) return;
    const selectedOrders = S.orders.filter((order) => S.orderPdfSelected.has(order.id));
    const selectedCount = selectedOrders.length;
    const selectedTotal = selectedOrders.reduce((sum, order) => sum + number(order.total_amount), 0);
    const selectedVat = vatAmount(selectedTotal);
    const selectedGross = totalWithVat(selectedTotal);
    const cancelled = selectedOrders.filter((order) => order.status === 'cancelado');
    E.ordersPdfToolbar.classList.remove('d-none');
    if (E.ordersPeriodAssignment) E.ordersPeriodAssignment.classList.toggle('d-none', !isFullAdmin());
    E.ordersPdfSelectedCount.textContent = String(selectedCount);
    E.ordersSelectionCount.textContent = String(selectedCount);
    E.ordersSelectionTotal.textContent = formatCurrency(selectedTotal);
    E.ordersSelectionVat.textContent = formatCurrency(selectedVat);
    E.ordersSelectionTotalWithVat.textContent = formatCurrency(selectedGross);
    E.assignOrdersPeriodButton.disabled = selectedCount === 0 || !E.ordersAssignPeriod.value;
    E.clearOrdersPeriodButton.disabled = selectedCount === 0;
    E.ordersSelectionCancelled.classList.toggle('d-none', cancelled.length === 0);
    E.ordersSelectionCancelled.textContent = cancelled.length
      ? `${cancelled.length} ${cancelled.length === 1 ? 'pedido cancelado incluido' : 'pedidos cancelados incluidos'} en la selección.`
      : '';
    E.generateOrdersPdfButton.disabled = selectedCount === 0;
    E.copyOrdersSelectionTotalButton.disabled = selectedCount === 0;
    E.clearOrdersPdfSelectionButton.classList.toggle('d-none', selectedCount === 0);
    E.ordersPdfSelectionText.textContent = selectedCount
      ? 'La misma selección sirve para controlar el total y, si querés, generar el PDF para el proveedor.'
      : 'Marcá pedidos para calcular su total. Generar el PDF es una acción independiente.';

    const visibleIds = filtered.map((order) => order.id);
    const visibleSelected = visibleIds.filter((id) => S.orderPdfSelected.has(id)).length;
    E.ordersPdfSelectAll.checked = visibleIds.length > 0 && visibleSelected === visibleIds.length;
    E.ordersPdfSelectAll.indeterminate = visibleSelected > 0 && visibleSelected < visibleIds.length;
    E.ordersPdfSelectAll.disabled = visibleIds.length === 0;
  }

  function orderAccountingPeriodKey(order) {
    const value = String(order?.accounting_period || '').trim();
    return /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : '';
  }

  function formatAccountingPeriod(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})/);
    if (!match) return 'Sin asignar';
    const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
    const text = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(date);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  async function setSelectedOrdersAccountingPeriod(period) {
    if (!isFullAdmin()) return;
    const ids = [...S.orderPdfSelected];
    if (!ids.length) return toast('Seleccioná al menos un pedido.', 'error');
    buttonBusy(E.assignOrdersPeriodButton, true, 'Guardando...');
    try {
      const { error } = await S.sb.rpc('admin_set_orders_accounting_period', {
        p_order_ids: ids,
        p_period: period ? `${period}-01` : null
      });
      if (error) throw error;
      await refreshAdmin(false);
      toast(period ? `${ids.length} pedido${ids.length === 1 ? '' : 's'} imputado${ids.length === 1 ? '' : 's'} a ${formatAccountingPeriod(period)}.` : `Mes contable quitado de ${ids.length} pedido${ids.length === 1 ? '' : 's'}.`, 'success');
    } catch (error) {
      console.error(error);
      const message = String(error?.message || '');
      toast(message.includes('admin_set_orders_accounting_period') || message.includes('schema cache') ? 'Falta ejecutar actualizar-facturacion-periodos-iva.sql en Supabase.' : (message || 'No se pudo asignar el mes.'), 'error');
    } finally {
      buttonBusy(E.assignOrdersPeriodButton, false);
      renderOrdersPdfToolbar();
    }
  }

  function assignSelectedOrdersAccountingPeriod() {
    const period = E.ordersAssignPeriod.value;
    if (!period) return toast('Elegí el mes al que corresponden los pedidos.', 'error');
    setSelectedOrdersAccountingPeriod(period);
  }

  function clearSelectedOrdersAccountingPeriod() {
    if (!S.orderPdfSelected.size) return;
    if (!confirm('¿Quitar el mes imputado de los pedidos seleccionados? La fecha de creación no se modifica.')) return;
    setSelectedOrdersAccountingPeriod(null);
  }

  function handleOrderPdfSelectionChange(event) {
    const checkbox = event.target.closest('[data-order-pdf-select]');
    if (!checkbox) return;
    const id = checkbox.dataset.orderPdfSelect;
    if (checkbox.checked) S.orderPdfSelected.add(id);
    else S.orderPdfSelected.delete(id);
    const row = checkbox.closest('tr');
    if (row) row.classList.toggle('order-row-pdf-selected', checkbox.checked);
    renderOrdersPdfToolbar();
  }

  function toggleVisibleOrderPdfSelections() {
    const filtered = filteredOrdersForView();
    const shouldSelect = E.ordersPdfSelectAll.checked;
    filtered.forEach((order) => {
      if (shouldSelect) S.orderPdfSelected.add(order.id);
      else S.orderPdfSelected.delete(order.id);
    });
    renderOrders();
  }

  function clearOrderPdfSelection() {
    S.orderPdfSelected.clear();
    renderOrders();
  }

  function copyOrdersSelectionTotal() {
    const selected = S.orders.filter((order) => S.orderPdfSelected.has(order.id));
    if (!selected.length) return;
    const total = selected.reduce((sum, order) => sum + number(order.total_amount), 0);
    const lines = [
      `PEDIDOS SELECCIONADOS: ${selected.length}`,
      ...selected.map((order) => `${order.order_code} · ${serviceById(order.service_id)?.name || 'Servicio'} · ${orderAccountingPeriodKey(order) ? formatAccountingPeriod(orderAccountingPeriodKey(order)) : 'Sin mes'} · Subtotal ${formatCurrency(order.total_amount)} · Total c/IVA ${formatCurrency(totalWithVat(order.total_amount))}`),
      `SUBTOTAL: ${formatCurrency(total)}`,
      `IVA 21%: ${formatCurrency(vatAmount(total))}`,
      `TOTAL CON IVA: ${formatCurrency(totalWithVat(total))}`
    ];
    copyText(lines.join('\n'));
  }

  function pdfSafeText(value) {
    return String(value ?? '')
      .replace(/[•·]/g, '-')
      .replace(/[→⇒]/g, '->')
      .replace(/[–—]/g, '-')
      .replace(/−/g, '-')
      .replace(/\u00a0/g, ' ');
  }

  function pdfMoney(value) {
    return pdfSafeText(formatCurrency(number(value)));
  }

  function generateSelectedOrdersPdf() {
    if (!S.orderPdfSelected.size) {
      toast('Seleccioná al menos un pedido.', 'error');
      return;
    }
    if (!window.jspdf?.jsPDF) {
      toast('No se pudo cargar el generador de PDF. Revisá la conexión y volvé a intentar.', 'error');
      return;
    }

    const selected = S.orders
      .filter((order) => S.orderPdfSelected.has(order.id))
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    if (!selected.length) return;

    buttonBusy(E.generateOrdersPdfButton, true, 'Generando PDF...');
    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const marginX = 14;
      const top = 14;
      const bottom = 14;
      const contentW = pageW - marginX * 2;
      let y = top;
      let pageStarted = false;
      let currentOrderCode = '';
      let continuation = false;

      const setFont = (style = 'normal', size = 10) => { doc.setFont('helvetica', style); doc.setFontSize(size); };
      const line = (x1, y1, x2, y2) => { doc.setDrawColor(220); doc.line(x1, y1, x2, y2); };
      const addFooter = () => {
        const p = doc.internal.getNumberOfPages();
        setFont('normal', 7.5);
        doc.setTextColor(125);
        doc.text(`Clean It - Pedido para proveedor - Página ${p}`, marginX, pageH - 6);
        doc.text(pdfSafeText(new Date().toLocaleString('es-AR')), pageW - marginX, pageH - 6, { align: 'right' });
        doc.setTextColor(0);
      };
      const startPage = (order, isContinuation = false) => {
        if (pageStarted) {
          addFooter();
          doc.addPage();
        }
        pageStarted = true;
        continuation = isContinuation;
        currentOrderCode = order.order_code;
        y = top;
        doc.setFillColor(13, 110, 253);
        doc.roundedRect(marginX, y, 13, 13, 2.5, 2.5, 'F');
        setFont('bold', 8.5);
        doc.setTextColor(255);
        doc.text('CI', marginX + 6.5, y + 8.6, { align: 'center' });
        doc.setTextColor(0);
        setFont('bold', 15);
        doc.text(pdfSafeText(`PEDIDO ${order.order_code}${isContinuation ? ' - CONTINUACIÓN' : ''}`), marginX + 18, y + 5.2);
        setFont('normal', 8.5);
        doc.setTextColor(105);
        doc.text('Clean It - Solicitud de insumos', marginX + 18, y + 10.5);
        doc.setTextColor(0);
        y += 18;
        line(marginX, y, pageW - marginX, y);
        y += 5;
      };
      const ensureSpace = (needed, order, repeatItemsHeader = false) => {
        if (y + needed <= pageH - bottom - 7) return;
        startPage(order, true);
        if (repeatItemsHeader) drawItemsHeader();
      };
      const drawLabelValue = (label, value, x, yy, width) => {
        setFont('bold', 7.5);
        doc.setTextColor(105);
        doc.text(pdfSafeText(label).toUpperCase(), x, yy);
        setFont('bold', 9.5);
        doc.setTextColor(25);
        const rows = doc.splitTextToSize(pdfSafeText(value || '-'), width);
        doc.text(rows, x, yy + 4.5);
        doc.setTextColor(0);
        return rows.length;
      };
      const itemCols = {
        qty: { x: marginX, w: 20 },
        sku: { x: marginX + 20, w: 34 },
        name: { x: marginX + 54, w: 66 },
        price: { x: marginX + 120, w: 31 },
        amount: { x: marginX + 151, w: 31 }
      };
      const cellPad = 2;
      const drawItemColumnGuides = (topY, height) => {
        doc.setDrawColor(235);
        [itemCols.sku.x, itemCols.name.x, itemCols.price.x, itemCols.amount.x].forEach((xx) => doc.line(xx, topY, xx, topY + height));
        doc.setDrawColor(220);
      };
      const drawItemsHeader = () => {
        doc.setFillColor(244, 247, 251);
        doc.rect(marginX, y, contentW, 8, 'F');
        drawItemColumnGuides(y, 8);
        setFont('bold', 7.2);
        doc.setTextColor(90);
        doc.text('CANT.', itemCols.qty.x + cellPad, y + 5.1);
        doc.text('SKU', itemCols.sku.x + cellPad, y + 5.1);
        doc.text('INSUMO', itemCols.name.x + cellPad, y + 5.1);
        doc.text('PRECIO', itemCols.price.x + itemCols.price.w - cellPad, y + 5.1, { align: 'right' });
        doc.text('IMPORTE', itemCols.amount.x + itemCols.amount.w - cellPad, y + 5.1, { align: 'right' });
        doc.setTextColor(0);
        y += 8;
      };
      const drawOrderSummary = (order) => {
        const service = serviceById(order.service_id);
        const colW = (contentW - 6) / 2;
        const leftX = marginX;
        const rightX = marginX + colW + 6;
        const rowsA = drawLabelValue('Servicio', service?.name || 'Servicio', leftX, y, colW);
        const rowsB = drawLabelValue('Operario responsable', order.reporter_name, rightX, y, colW);
        y += Math.max(rowsA, rowsB) * 4.2 + 8;
        const rowsC = drawLabelValue('Dirección', service?.address || '-', leftX, y, colW);
        const rowsD = drawLabelValue('Frecuencia', service?.frequency || 'No informada', rightX, y, colW);
        y += Math.max(rowsC, rowsD) * 4.2 + 8;
        const rowsE = drawLabelValue('Fecha', dtf.format(new Date(order.created_at)), leftX, y, colW);
        const rowsF = drawLabelValue('Prioridad / Estado', `${PRIORITY_LABELS[order.priority] || order.priority} / ${STATUS_LABELS[order.status] || order.status}`, rightX, y, colW);
        y += Math.max(rowsE, rowsF) * 4.2 + 8;
        const mode = order.pickup_at_naon === true
          ? `Retiro en Naón (${formatPercent(order.discount_percent_snapshot || NAON_DISCOUNT_PERCENT)} descuento)`
          : (order.pickup_at_naon === false ? 'Entrega directa al servicio (sin descuento)' : 'Pendiente de definir');
        const rowsG = drawLabelValue('Modalidad', mode, leftX, y, contentW);
        y += rowsG * 4.2 + 8;
      };

      selected.forEach((order) => {
        startPage(order, false);
        drawOrderSummary(order);
        ensureSpace(18, order);
        setFont('bold', 10.5);
        doc.text('INSUMOS', marginX, y);
        y += 4;
        drawItemsHeader();

        const items = itemsForOrder(order.id);
        items.forEach((item) => {
          const qtyValue = pdfSafeText(formatQty(item.quantity));
          const unitLines = doc.splitTextToSize(pdfSafeText(item.unit || 'unidad'), itemCols.qty.w - cellPad * 2);
          const skuLines = doc.splitTextToSize(pdfSafeText(item.item_sku || '-'), itemCols.sku.w - cellPad * 2);
          const nameLines = doc.splitTextToSize(pdfSafeText(item.item_name || 'Insumo'), itemCols.name.w - cellPad * 2);
          const noteLines = item.notes ? doc.splitTextToSize(pdfSafeText(`Obs.: ${item.notes}`), itemCols.name.w - cellPad * 2) : [];
          const priceLines = order.pickup_at_naon === true
            ? [
                pdfSafeText(`${pdfMoney(orderItemBaseUnitPrice(item))} lista`),
                pdfSafeText(`${pdfMoney(item.unit_price)} Naón`)
              ]
            : [pdfSafeText(pdfMoney(item.unit_price)), 'c/u'];
          const qtyLineCount = 1 + unitLines.length;
          const nameLineCount = nameLines.length + noteLines.length;
          const rowLines = Math.max(1, qtyLineCount, skuLines.length, nameLineCount, priceLines.length);
          const rowH = Math.max(12, rowLines * 4 + 4);
          ensureSpace(rowH, order, true);

          drawItemColumnGuides(y, rowH);

          setFont('bold', 8.1);
          doc.text(qtyValue, itemCols.qty.x + cellPad, y + 5);
          if (unitLines.length) {
            setFont('normal', 6.9);
            doc.setTextColor(100);
            doc.text(unitLines, itemCols.qty.x + cellPad, y + 9);
            doc.setTextColor(0);
          }

          setFont('normal', 7.1);
          doc.text(skuLines, itemCols.sku.x + cellPad, y + 5);

          setFont('bold', 7.8);
          doc.text(nameLines, itemCols.name.x + cellPad, y + 5);
          if (noteLines.length) {
            setFont('normal', 6.9);
            doc.setTextColor(100);
            doc.text(noteLines, itemCols.name.x + cellPad, y + 5 + nameLines.length * 4);
            doc.setTextColor(0);
          }

          setFont('normal', 7.2);
          doc.text(priceLines, itemCols.price.x + itemCols.price.w - cellPad, y + 5, { align: 'right' });

          setFont('bold', 7.8);
          const amountLines = doc.splitTextToSize(pdfMoney(item.line_total), itemCols.amount.w - cellPad * 2);
          doc.text(amountLines, itemCols.amount.x + itemCols.amount.w - cellPad, y + 5, { align: 'right' });

          line(marginX, y + rowH, pageW - marginX, y + rowH);
          y += rowH;
        });

        const summaryLines = [];
        if (order.pickup_at_naon === true) {
          summaryLines.push(['Subtotal sin descuento', order.gross_total_amount || order.total_amount]);
          summaryLines.push([`Descuento Naón (${formatPercent(order.discount_percent_snapshot || NAON_DISCOUNT_PERCENT)})`, -Math.abs(number(order.discount_amount))]);
        }
        summaryLines.push(['TOTAL', order.total_amount]);
        const summaryHeight = summaryLines.length * 7 + 9;
        ensureSpace(summaryHeight + (order.notes ? 18 : 0) + 20, order);
        y += 5;
        summaryLines.forEach(([label, amount]) => {
          setFont(label === 'TOTAL' ? 'bold' : 'normal', label === 'TOTAL' ? 11 : 8.5);
          doc.text(pdfSafeText(label), pageW - marginX - 72, y + 4);
          doc.text(pdfMoney(amount), pageW - marginX, y + 4, { align: 'right' });
          y += 7;
        });

        if (number(order.monthly_billing_snapshot) > 0) {
          setFont('normal', 7.8);
          doc.setTextColor(100);
          doc.text(pdfSafeText(`Control presupuestario: tope ${formatPercent(order.budget_limit_percent_snapshot)} = ${formatCurrency(order.budget_limit_amount_snapshot)} | ${budgetStatusText(order.budget_status)}`), marginX, y + 3, { maxWidth: contentW });
          doc.setTextColor(0);
          y += 8;
        }
        if (order.notes) {
          setFont('bold', 8);
          doc.text('OBSERVACIÓN', marginX, y + 3);
          y += 6;
          setFont('normal', 8.3);
          const note = doc.splitTextToSize(pdfSafeText(order.notes), contentW);
          doc.text(note, marginX, y + 2);
          y += note.length * 4.2 + 4;
        }
      });

      if (pageStarted) addFooter();
      const stamp = localDateKey(new Date()).replaceAll('-', '');
      const filename = `Pedidos_CleanIt_${stamp}_${selected.length}${selected.length === 1 ? '_pedido' : '_pedidos'}.pdf`;
      doc.save(filename);
      toast(`PDF generado con ${selected.length} ${selected.length === 1 ? 'pedido' : 'pedidos'}.`, 'success');
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo generar el PDF.', 'error');
    } finally {
      buttonBusy(E.generateOrdersPdfButton, false);
      renderOrdersPdfToolbar();
    }
  }

  function orderStatusHistory(orderId) {
    const cached = S.orderStatusTimelineByOrder.get(orderId);
    const source = Array.isArray(cached) ? cached : S.history.filter((entry) => entry.order_id === orderId);
    return source
      .filter((entry) => !entry.old_status || entry.old_status !== entry.new_status)
      .slice()
      .sort((a, b) => new Date(a.changed_at) - new Date(b.changed_at));
  }

  function latestOrderStatusEvent(order) {
    const events = orderStatusHistory(order.id);
    return events.length ? events[events.length - 1] : null;
  }

  async function loadOrderStatusTimeline(orderId) {
    if (!S.sb || !orderId) return;
    try {
      const { data, error } = await S.sb
        .from('order_status_history')
        .select('*')
        .eq('order_id', orderId)
        .order('changed_at', { ascending: true });
      if (error) throw error;
      S.orderStatusTimelineByOrder.set(orderId, data || []);
      if (S.selectedOrderId === orderId) {
        const current = S.orders.find((item) => item.id === orderId);
        if (current) renderOrderDetail(current);
      }
    } catch (error) {
      console.warn('No se pudo cargar el historial completo de estados del pedido.', error);
    }
  }

  function renderOrderStatusTimeline(order) {
    if (!E.orderDetailStatusHistory) return;
    const events = orderStatusHistory(order.id);
    if (!events.length) {
      E.orderDetailStatusHistory.innerHTML = `<div class="order-status-timeline-card"><div class="order-status-timeline-head"><div><div class="eyebrow">Trazabilidad</div><h6 class="fw-black mb-0">Historial de estados</h6></div></div><div class="order-status-timeline-empty">Todavía no hay cambios de estado registrados para este pedido.</div></div>`;
      return;
    }

    const rows = events.slice().reverse().map((entry, index) => {
      const profile = S.profiles.find((item) => item.id === entry.changed_by);
      const userName = profile?.full_name || profile?.email || 'Sistema';
      const initial = !entry.old_status;
      const title = initial
        ? `Pedido creado en ${STATUS_LABELS[entry.new_status] || entry.new_status}`
        : `${STATUS_LABELS[entry.old_status] || entry.old_status} → ${STATUS_LABELS[entry.new_status] || entry.new_status}`;
      return `<div class="order-status-timeline-row${index === 0 ? ' is-current' : ''}">
        <div class="order-status-timeline-marker"><span></span></div>
        <div class="order-status-timeline-content">
          <div class="order-status-timeline-title">${eh(title)}</div>
          <div class="order-status-timeline-meta"><i class="bi bi-clock me-1"></i>${eh(dtf.format(new Date(entry.changed_at)))} · ${eh(userName)}</div>
          ${entry.notes ? `<div class="order-status-timeline-note">${eh(entry.notes)}</div>` : ''}
        </div>
        <span class="status-badge ${ea(entry.new_status)}">${eh(STATUS_LABELS[entry.new_status] || entry.new_status)}</span>
      </div>`;
    }).join('');

    E.orderDetailStatusHistory.innerHTML = `<div class="order-status-timeline-card">
      <div class="order-status-timeline-head"><div><div class="eyebrow">Trazabilidad</div><h6 class="fw-black mb-0">Historial de estados</h6></div><span class="order-status-timeline-count">${events.length} ${events.length === 1 ? 'registro' : 'registros'}</span></div>
      <div class="order-status-timeline-list">${rows}</div>
    </div>`;
  }

  function openOrder(orderId) {
    const order = S.orders.find((item) => item.id === orderId);
    if (!order) return;
    S.selectedOrderId = orderId;
    resetOrderEditState();
    renderOrderDetail(order);
    M.orderDetail.show();
    loadOrderStatusTimeline(orderId);
  }

  function renderOrderDetail(order) {
    const service = serviceById(order.service_id);
    const items = itemsForOrder(order.id);

    E.orderDetailTitle.textContent = order.order_code;
    const creator = S.profiles.find((profile) => profile.id === order.created_by);
    const deliveryMode = order.pickup_at_naon === true
      ? `Retiro en Naón · ${formatPercent(order.discount_percent_snapshot || NAON_DISCOUNT_PERCENT)} aplicado`
      : (order.pickup_at_naon === false ? 'Entrega directa al servicio · sin descuento' : 'Pendiente de definir por Operaciones');
    const latestStatusEvent = latestOrderStatusEvent(order);
    const latestStatusDate = latestStatusEvent?.changed_at || order.created_at;
    const detailMeta = [
      ['Servicio', service?.name || 'Servicio eliminado'],
      ['Dirección', service?.address || 'No informada'],
      ['Frecuencia', service?.frequency || 'No informada'],
      ['Operario responsable', order.reporter_name],
      ['Cargado por', creator?.full_name || creator?.email || 'Usuario no disponible'],
      ['Fecha de creación', dtf.format(new Date(order.created_at))],
      ['Mes imputado', orderAccountingPeriodKey(order) ? formatAccountingPeriod(orderAccountingPeriodKey(order)) : 'Sin asignar'],
      ['Prioridad', PRIORITY_LABELS[order.priority] || order.priority],
      ['Estado', STATUS_LABELS[order.status] || order.status],
      ['Último cambio de estado', dtf.format(new Date(latestStatusDate))],
      ['Contenido', `${order.total_items} insumos · ${formatQty(order.total_units)} unidades`],
      ['Modalidad', deliveryMode]
    ];
    if (order.pickup_at_naon === true) {
      detailMeta.push(['Subtotal sin descuento', formatCurrency(order.gross_total_amount || order.total_amount)]);
      detailMeta.push([`Descuento Naón (${formatPercent(order.discount_percent_snapshot || NAON_DISCOUNT_PERCENT)})`, `− ${formatCurrency(order.discount_amount)}`]);
    }
    detailMeta.push(['Subtotal pedido', formatCurrency(order.total_amount)]);
    detailMeta.push(['IVA 21%', formatCurrency(vatAmount(order.total_amount))]);
    detailMeta.push(['Total con IVA', formatCurrency(totalWithVat(order.total_amount))]);
    renderOrderBillingReferenceAlert(order);
    E.orderDetailBudgetOverview.innerHTML = orderBudgetOverview(order);
    E.orderDetailMeta.innerHTML = detailMeta.map(([label, value]) => `<div class="order-meta-card"><div class="order-meta-label">${eh(label)}</div><div class="order-meta-value">${eh(value)}</div></div>`).join('');
    renderOrderStatusTimeline(order);

    E.orderDetailItems.innerHTML = items.map((item) => {
      const basePrice = orderItemBaseUnitPrice(item);
      const pricingText = order.pickup_at_naon === true
        ? `Precio de lista: ${formatCurrency(basePrice)} · Precio Naón: ${formatCurrency(item.unit_price)}`
        : `Precio unitario: ${formatCurrency(item.unit_price)}`;
      return `
      <div class="order-detail-item">
        <img class="order-detail-thumb" src="${ea(item.image_url || 'assets/materials/default.svg')}" alt="${ea(item.item_name)}" onerror="this.src='assets/materials/default.svg'">
        <div><div class="order-detail-name">${eh(item.item_name)}</div><div class="order-detail-sub">${eh(item.item_sku ? `SKU ${item.item_sku} · ` : '')}${eh(item.category || (item.is_custom ? 'No listado' : 'General'))}${item.notes ? ` · ${eh(item.notes)}` : ''}</div><div class="order-detail-sub">${eh(pricingText)}</div></div>
        <div class="order-detail-qty">${formatQty(item.quantity)}<div class="order-detail-sub">${eh(item.unit || 'unidad')}</div><strong class="order-line-total">${eh(formatCurrency(item.line_total))}</strong></div>
      </div>`;
    }).join('');

    E.orderDetailNotesWrap.classList.toggle('d-none', !order.notes);
    E.orderDetailNotes.textContent = order.notes || '';
    E.orderDetailStatus.value = order.status;

    const closed = ['entregado', 'cancelado'].includes(order.status);
    E.editOrderButton.classList.toggle('d-none', !isFullAdmin() || closed);
    E.editOrderButton.title = closed ? 'Reabrí el pedido antes de modificar sus insumos.' : '';
    setOrderEditMode(false);
  }

  function resetOrderEditState() {
    S.orderEditDraft = [];
    S.orderEditOriginalUpdatedAt = null;
    S.orderEditMode = false;
    S.orderEditPickupAtNaon = true;
    if (E.orderNaonPickupCheckbox) E.orderNaonPickupCheckbox.checked = true;
    if (E.orderEditItems) E.orderEditItems.innerHTML = '';
    if (E.orderAddMaterialSelect) E.orderAddMaterialSelect.innerHTML = '<option value="">Seleccionar insumo...</option>';
    if (E.orderBillingReferenceAlert) {
      E.orderBillingReferenceAlert.innerHTML = '';
      E.orderBillingReferenceAlert.classList.add('d-none');
    }
  }

  function startOrderEdit() {
    if (!isFullAdmin()) {
      toast('Solo el administrador puede modificar el contenido de un pedido.', 'error');
      return;
    }
    const order = getSelectedOrder();
    if (!order) return;
    const billingReferenceState = orderBillingReferenceState(order);
    if (billingReferenceState.needsReview) {
      toast('Primero elegí si este pedido usará la facturación anterior o la nueva.', 'error');
      E.orderBillingReferenceAlert?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (['entregado', 'cancelado'].includes(order.status)) {
      toast('El pedido está cerrado. Reabrilo antes de modificar sus insumos.', 'error');
      return;
    }

    S.orderEditDraft = itemsForOrder(order.id).map((item, index) => ({
      key: item.id,
      source_item_id: item.id,
      material_id: item.material_id || null,
      item_name: item.item_name,
      item_sku: item.item_sku || '',
      category: item.category || (item.is_custom ? 'Excepción' : 'General'),
      unit: item.unit || 'unidad',
      quantity: number(item.quantity),
      unit_price: number(item.unit_price),
      list_unit_price: orderItemBaseUnitPrice(item),
      notes: item.notes || '',
      image_url: item.image_url || 'assets/materials/default.svg',
      is_custom: Boolean(item.is_custom),
      sort_order: number(item.sort_order) || ((index + 1) * 10),
      is_new: false
    }));
    S.orderEditOriginalUpdatedAt = order.updated_at;
    S.orderEditPickupAtNaon = order.pickup_at_naon == null ? true : Boolean(order.pickup_at_naon);
    E.orderNaonPickupCheckbox.checked = S.orderEditPickupAtNaon;
    setOrderEditMode(true);
    renderOrderNaonOption();
    renderOrderEditItems();
    renderOrderAddMaterialOptions();
    renderOrderEditSummary();
  }

  function cancelOrderEdit() {
    const order = getSelectedOrder();
    resetOrderEditState();
    if (order) renderOrderDetail(order);
  }

  function setOrderEditMode(enabled) {
    S.orderEditMode = Boolean(enabled);
    E.orderDetailReadOnly.classList.toggle('d-none', enabled);
    E.orderEditPanel.classList.toggle('d-none', !enabled);
    E.orderDetailShareActions.classList.toggle('d-none', enabled);
    E.orderStatusControls.classList.toggle('d-none', enabled);
    E.orderEditControls.classList.toggle('d-none', !enabled);
    E.editOrderButton.classList.toggle('d-none', enabled || !isFullAdmin() || ['entregado', 'cancelado'].includes(getSelectedOrder()?.status));
    E.orderDetailStatus.disabled = enabled;
  }

  function renderOrderEditItems() {
    E.orderEditItems.innerHTML = S.orderEditDraft.map((item) => {
      const basePrice = orderEditBaseUnitPrice(item);
      const effectivePrice = orderEditEffectiveUnitPrice(item);
      const pricingText = S.orderEditPickupAtNaon
        ? `Precio de lista: ${formatCurrency(basePrice)} · Naón −${formatPercent(NAON_DISCOUNT_PERCENT)}: ${formatCurrency(effectivePrice)}`
        : `Precio unitario: ${formatCurrency(basePrice)} · Sin descuento`;
      return `
      <div class="order-edit-item" data-order-edit-row="${ea(item.key)}">
        <img class="order-detail-thumb" src="${ea(item.image_url || 'assets/materials/default.svg')}" alt="${ea(item.item_name)}" onerror="this.src='assets/materials/default.svg'">
        <div class="order-edit-item-info">
          <div class="order-detail-name">${eh(item.item_name)}</div>
          <div class="order-detail-sub">${eh(item.item_sku ? `SKU ${item.item_sku} · ` : '')}${eh(item.category || 'General')} · ${eh(item.unit || 'unidad')}</div>
          <div class="order-detail-sub">${eh(pricingText)}${item.is_new ? ' · Precio actual del catálogo' : ' · Precio base registrado'}</div>
        </div>
        <div class="order-edit-item-actions">
          <div class="order-edit-qty-control">
            <button class="btn btn-outline-secondary" type="button" data-order-edit-action="minus" data-order-edit-key="${ea(item.key)}" aria-label="Restar una unidad"><i class="bi bi-dash-lg"></i></button>
            <input class="form-control order-edit-qty-input" type="number" min="0.01" max="999" step="0.01" value="${ea(formatInputQty(item.quantity))}" data-order-edit-input data-order-edit-key="${ea(item.key)}" aria-label="Cantidad de ${ea(item.item_name)}">
            <button class="btn btn-outline-primary" type="button" data-order-edit-action="plus" data-order-edit-key="${ea(item.key)}" aria-label="Sumar una unidad"><i class="bi bi-plus-lg"></i></button>
          </div>
          <strong class="order-edit-line-total" data-order-edit-line-total>${eh(formatCurrency(roundMoney(number(item.quantity) * effectivePrice)))}</strong>
          <button class="btn btn-outline-danger btn-sm order-edit-remove" type="button" data-order-edit-remove="${ea(item.key)}"><i class="bi bi-trash3 me-1"></i>Quitar</button>
        </div>
      </div>`;
    }).join('') || '<div class="empty-inline border rounded-4">El pedido quedó sin insumos. Agregá al menos uno para poder guardar.</div>';
  }

  function renderOrderAddMaterialOptions() {
    const order = getSelectedOrder();
    if (!order) return;
    const selectedMaterialIds = new Set(S.orderEditDraft.map((item) => item.material_id).filter(Boolean));
    const available = S.materials
      .filter((material) => material.active !== false)
      .filter((material) => !isMaterialHiddenForService(material.id, order.service_id))
      .filter((material) => !selectedMaterialIds.has(material.id))
      .sort(materialSort);

    E.orderAddMaterialSelect.innerHTML = '<option value="">Seleccionar insumo...</option>' + available
      .map((material) => {
        const effectivePrice = S.orderEditPickupAtNaon ? applyNaonDiscount(material.unit_price) : roundMoney(material.unit_price);
        const priceLabel = S.orderEditPickupAtNaon ? ` · Naón ${formatCurrency(effectivePrice)}` : ` · ${formatCurrency(effectivePrice)}`;
        return `<option value="${ea(material.id)}">${eh(material.name)}${material.sku ? ` · SKU ${eh(material.sku)}` : ''}${eh(priceLabel)}</option>`;
      })
      .join('');
    E.orderAddMaterialSelect.disabled = available.length === 0;
    E.addOrderMaterialButton.disabled = available.length === 0;
    E.orderAddMaterialHelp.textContent = available.length
      ? `${available.length} insumos habilitados disponibles para sumar.`
      : 'No quedan insumos habilitados para agregar.';
  }

  function addMaterialToOrderDraft() {
    if (!S.orderEditMode || !isFullAdmin()) return;
    const materialId = E.orderAddMaterialSelect.value;
    if (!materialId) {
      toast('Seleccioná un insumo para agregar.', 'error');
      return;
    }
    const material = S.materials.find((item) => item.id === materialId && item.active !== false);
    const order = getSelectedOrder();
    if (!material || !order || isMaterialHiddenForService(material.id, order.service_id)) {
      toast('Ese insumo no está habilitado para el servicio.', 'error');
      return;
    }

    const duplicate = S.orderEditDraft.find((item) => item.material_id === material.id);
    if (duplicate) {
      duplicate.quantity = clampQty(number(duplicate.quantity) + number(material.suggested_quantity || 1), 0.01);
    } else {
      S.orderEditDraft.push({
        key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        source_item_id: null,
        material_id: material.id,
        item_name: material.name,
        item_sku: material.sku || '',
        category: material.category || 'General',
        unit: material.unit || 'unidad',
        quantity: clampQty(material.suggested_quantity || 1, 0.01),
        unit_price: number(material.unit_price),
        list_unit_price: roundMoney(material.unit_price),
        notes: '',
        image_url: material.image_url || 'assets/materials/default.svg',
        is_custom: false,
        sort_order: (S.orderEditDraft.length + 1) * 10,
        is_new: true
      });
    }

    renderOrderEditItems();
    renderOrderAddMaterialOptions();
    renderOrderEditSummary();
  }

  function changeOrderEditQty(key, delta) {
    if (!S.orderEditMode) return;
    const item = S.orderEditDraft.find((row) => row.key === key);
    if (!item) return;
    const next = Math.round((number(item.quantity) + delta) * 100) / 100;
    if (next <= 0) {
      removeOrderEditItem(key);
      return;
    }
    item.quantity = clampQty(next, 0.01);
    renderOrderEditItems();
    renderOrderEditSummary();
  }

  function updateOrderEditInput(input) {
    if (!S.orderEditMode) return;
    const item = S.orderEditDraft.find((row) => row.key === input.dataset.orderEditKey);
    if (!item) return;
    item.quantity = input.value === '' ? 0 : clampQty(input.value, 0);
    const row = input.closest('[data-order-edit-row]');
    const lineTotal = row?.querySelector('[data-order-edit-line-total]');
    if (lineTotal) lineTotal.textContent = formatCurrency(roundMoney(number(item.quantity) * orderEditEffectiveUnitPrice(item)));
    input.classList.toggle('is-invalid', number(item.quantity) <= 0 || number(item.quantity) > 999);
    renderOrderEditSummary();
  }

  function removeOrderEditItem(key) {
    if (!S.orderEditMode) return;
    S.orderEditDraft = S.orderEditDraft.filter((item) => item.key !== key);
    renderOrderEditItems();
    renderOrderAddMaterialOptions();
    renderOrderEditSummary();
  }

  function handleOrderNaonPickupChange() {
    if (!S.orderEditMode || !isFullAdmin()) return;
    S.orderEditPickupAtNaon = Boolean(E.orderNaonPickupCheckbox.checked);
    renderOrderNaonOption();
    renderOrderEditItems();
    renderOrderAddMaterialOptions();
    renderOrderEditSummary();
  }

  function renderOrderNaonOption() {
    if (!E.orderNaonPickupBadge || !E.orderNaonPickupHelp) return;
    E.orderNaonPickupBadge.textContent = S.orderEditPickupAtNaon ? `${formatPercent(NAON_DISCOUNT_PERCENT)} aplicado` : 'Sin descuento';
    E.orderNaonPickupBadge.classList.toggle('is-active', S.orderEditPickupAtNaon);
    E.orderNaonPickupHelp.textContent = S.orderEditPickupAtNaon
      ? 'El proveedor deja el pedido en Naón. Se descuenta el 7% en cada precio unitario.'
      : 'El proveedor entrega directamente en el servicio. Se mantienen los precios de lista.';
  }

  function orderItemBaseUnitPrice(item) {
    return item?.list_unit_price == null ? roundMoney(item?.unit_price) : roundMoney(item.list_unit_price);
  }

  function orderEditBaseUnitPrice(item) {
    return item?.list_unit_price == null ? roundMoney(item?.unit_price) : roundMoney(item.list_unit_price);
  }

  function applyNaonDiscount(value) {
    return roundMoney(roundMoney(value) * (1 - NAON_DISCOUNT_PERCENT / 100));
  }

  function orderEditEffectiveUnitPrice(item) {
    const basePrice = orderEditBaseUnitPrice(item);
    return S.orderEditPickupAtNaon ? applyNaonDiscount(basePrice) : basePrice;
  }

  function orderEditMetrics(order) {
    const validItems = S.orderEditDraft.filter((item) => number(item.quantity) > 0);
    const totalUnits = validItems.reduce((sum, item) => sum + number(item.quantity), 0);
    const grossTotalAmount = roundMoney(validItems.reduce((sum, item) => sum + roundMoney(number(item.quantity) * orderEditBaseUnitPrice(item)), 0));
    const totalAmount = roundMoney(validItems.reduce((sum, item) => sum + roundMoney(number(item.quantity) * orderEditEffectiveUnitPrice(item)), 0));
    const discountAmount = roundMoney(Math.max(0, grossTotalAmount - totalAmount));
    const billing = number(order?.monthly_billing_snapshot);
    const limitAmount = number(order?.budget_limit_amount_snapshot);
    const sevenAmount = number(order?.budget_seven_percent_snapshot);
    const status = billing <= 0 ? 'sin_configurar' : (totalAmount > sevenAmount ? 'sobre_7' : (totalAmount > limitAmount ? 'sobre_limite' : 'dentro'));
    const differenceToSeven = roundMoney(sevenAmount - totalAmount);
    const usagePercent = sevenAmount > 0 ? totalAmount / sevenAmount * 100 : 0;
    return { totalItems: validItems.length, totalUnits, grossTotalAmount, totalAmount, discountAmount, billing, limitAmount, sevenAmount, status, differenceToSeven, usagePercent };
  }

  function renderOrderEditSummary() {
    const order = getSelectedOrder();
    if (!order) return;
    const metrics = orderEditMetrics(order);
    const statusClass = metrics.status === 'sobre_7' ? 'danger' : (metrics.status === 'sobre_limite' ? 'warning' : (metrics.status === 'dentro' ? 'success' : 'muted'));
    const differenceText = metrics.status === 'sin_configurar'
      ? 'El servicio no tiene facturación mensual configurada.'
      : (metrics.differenceToSeven >= 0
        ? `Margen hasta el 7%: ${formatCurrency(metrics.differenceToSeven)}`
        : `Exceso sobre el 7%: ${formatCurrency(Math.abs(metrics.differenceToSeven))}`);
    const progress = Math.max(0, Math.min(100, metrics.usagePercent));

    E.orderEditBudgetSummary.className = `order-edit-budget-summary is-${statusClass}`;
    E.orderEditBudgetSummary.innerHTML = `
      <div class="order-edit-budget-head">
        <div><div class="order-meta-label">Total ajustado</div><div class="order-edit-total">${eh(formatCurrency(metrics.totalAmount))}</div></div>
        <span class="order-edit-status-pill">${eh(budgetStatusText(metrics.status))}</span>
      </div>
      <div class="order-edit-price-breakdown">
        <span>Subtotal sin descuento: <strong>${eh(formatCurrency(metrics.grossTotalAmount))}</strong></span>
        <span class="${S.orderEditPickupAtNaon ? 'is-discount' : ''}">${S.orderEditPickupAtNaon ? `Descuento Naón (${formatPercent(NAON_DISCOUNT_PERCENT)}): <strong>− ${eh(formatCurrency(metrics.discountAmount))}</strong>` : 'Entrega al servicio: <strong>sin descuento</strong>'}</span>
      </div>
      <div class="order-edit-budget-grid">
        <div><span>Contenido</span><strong>${metrics.totalItems} insumos · ${eh(formatQty(metrics.totalUnits))} unidades</strong></div>
        <div><span>Límite configurado</span><strong>${metrics.billing > 0 ? `${eh(formatCurrency(metrics.limitAmount))} (${eh(formatPercent(order.budget_limit_percent_snapshot))})` : 'Sin configurar'}</strong></div>
        <div><span>Referencia máxima 7%</span><strong>${metrics.billing > 0 ? eh(formatCurrency(metrics.sevenAmount)) : 'Sin configurar'}</strong></div>
        <div class="order-edit-difference"><span>Resultado</span><strong>${eh(differenceText)}</strong></div>
      </div>
      ${metrics.billing > 0 ? `<div class="order-edit-progress" role="progressbar" aria-label="Uso de la referencia máxima del 7%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.max(0, Math.min(100, metrics.usagePercent)))}"><span style="width:${progress.toFixed(2)}%"></span>${budgetLimitMarker(order)}</div><div class="order-detail-sub mt-1">El pedido utiliza ${eh(formatPercent(metrics.usagePercent))} de la referencia del 7%. La marca vertical indica el límite operativo de ${eh(formatPercent(order.budget_limit_percent_snapshot))}.</div>` : ''}`;
  }

  async function saveOrderChanges() {
    if (!isFullAdmin() || !S.orderEditMode) {
      toast('No tenés permisos para modificar pedidos.', 'error');
      return;
    }
    const order = getSelectedOrder();
    if (!order) return;
    if (S.orderEditDraft.length < 1) {
      toast('El pedido debe conservar al menos un insumo.', 'error');
      return;
    }
    if (S.orderEditDraft.some((item) => number(item.quantity) <= 0 || number(item.quantity) > 999)) {
      toast('Revisá las cantidades. Deben ser mayores a 0 y no superar 999.', 'error');
      return;
    }

    const metrics = orderEditMetrics(order);
    if (metrics.status === 'sobre_7') {
      const accepted = confirm(`El pedido seguirá superando el 7% por ${formatCurrency(Math.abs(metrics.differenceToSeven))}. ¿Guardar igualmente?`);
      if (!accepted) return;
    } else if (metrics.status === 'sobre_limite') {
      const overLimit = Math.max(0, metrics.totalAmount - metrics.limitAmount);
      const accepted = confirm(`El pedido superará el límite configurado por ${formatCurrency(overLimit)}, aunque seguirá debajo del 7%. ¿Guardar igualmente?`);
      if (!accepted) return;
    }

    buttonBusy(E.saveOrderChangesButton, true, 'Guardando cambios...');
    try {
      const payload = S.orderEditDraft.map((item) => ({
        source_item_id: item.source_item_id || null,
        material_id: item.material_id || null,
        quantity: number(item.quantity)
      }));
      const { error } = await S.sb.rpc('admin_replace_order_items', {
        p_order_id: order.id,
        p_expected_updated_at: S.orderEditOriginalUpdatedAt,
        p_items: payload,
        p_pickup_at_naon: S.orderEditPickupAtNaon
      });
      if (error) throw error;

      const orderId = order.id;
      resetOrderEditState();
      await refreshAdmin(false);
      const updatedOrder = S.orders.find((item) => item.id === orderId);
      if (updatedOrder) {
        S.selectedOrderId = orderId;
        renderOrderDetail(updatedOrder);
      }
      toast('Pedido actualizado y totales recalculados.', 'success');
    } catch (error) {
      console.error(error);
      const message = String(error?.message || '');
      if (message.includes('modificado por otro usuario')) {
        toast('El pedido cambió mientras lo editabas. Actualizá y volvé a revisar.', 'error');
      } else if (message.includes('admin_replace_order_items') || message.includes('schema cache')) {
        toast('Falta ejecutar actualizar-descuento-naon.sql en Supabase.', 'error');
      } else {
        toast(message || 'No se pudieron guardar los cambios.', 'error');
      }
    } finally {
      buttonBusy(E.saveOrderChangesButton, false);
    }
  }

  async function saveSelectedOrderStatus() {
    if (!canOperateOrders()) { toast('No tenés permisos para cambiar estados.', 'error'); return; }
    const order = getSelectedOrder();
    if (!order) return;
    const nextStatus = E.orderDetailStatus.value;
    if (nextStatus === order.status) {
      toast('El pedido ya está en ese estado.', 'info');
      return;
    }

    buttonBusy(E.saveOrderStatusButton, true, 'Guardando...');
    try {
      const { error } = await S.sb.rpc('staff_update_order_status', {
        p_order_id: order.id,
        p_status: nextStatus,
        p_notes: null
      });
      if (error) throw error;
      await refreshAdmin(false);
      S.orderStatusTimelineByOrder.delete(order.id);
      await loadOrderStatusTimeline(order.id);
      const updatedOrder = S.orders.find((item) => item.id === order.id);
      if (updatedOrder) renderOrderDetail(updatedOrder);
      toast(`Estado actualizado a ${STATUS_LABELS[nextStatus] || nextStatus}. Fecha y hora registradas.`, 'success');
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo actualizar el estado.', 'error');
    } finally {
      buttonBusy(E.saveOrderStatusButton, false);
    }
  }

  async function deleteOrder(orderId) {
    if (!isFullAdmin()) { toast('El proveedor no puede eliminar pedidos.', 'error'); return; }
    const order = S.orders.find((item) => item.id === orderId);
    if (!order || !confirm(`¿Eliminar definitivamente el pedido ${order.order_code}? Esta acción no se puede deshacer.`)) return;
    try {
      const { error } = await S.sb.from('orders').delete().eq('id', orderId);
      if (error) throw error;
      await refreshAdmin(false);
      toast('Pedido eliminado.', 'success');
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo eliminar el pedido.', 'error');
    }
  }

  function buildOrderText(order) {
    const service = serviceById(order.service_id);
    const items = itemsForOrder(order.id);
    const lines = [
      `PEDIDO ${order.order_code}`,
      `Servicio: ${service?.name || 'Servicio'}`,
      service?.address ? `Dirección: ${service.address}` : null,
      service?.frequency ? `Frecuencia: ${service.frequency}` : `Frecuencia: No informada`,
      `Operario responsable: ${order.reporter_name}`,
      `Fecha: ${dtf.format(new Date(order.created_at))}`,
      `Mes imputado: ${orderAccountingPeriodKey(order) ? formatAccountingPeriod(orderAccountingPeriodKey(order)) : 'Sin asignar'}`,
      `Prioridad: ${PRIORITY_LABELS[order.priority] || order.priority}`,
      `Estado: ${STATUS_LABELS[order.status] || order.status}`,
      `Modalidad: ${order.pickup_at_naon === true ? `Retiro en Naón (${formatPercent(order.discount_percent_snapshot || NAON_DISCOUNT_PERCENT)} de descuento)` : (order.pickup_at_naon === false ? 'Entrega directa al servicio (sin descuento)' : 'Pendiente de definir')}`,
      '',
      'INSUMOS:'
    ].filter((line) => line !== null);

    items.forEach((item) => {
      const sku = item.item_sku ? ` [SKU ${item.item_sku}]` : '';
      const basePrice = orderItemBaseUnitPrice(item);
      const priceInfo = order.pickup_at_naon === true ? `${formatCurrency(basePrice)} lista → ${formatCurrency(item.unit_price)} Naón` : `${formatCurrency(item.unit_price)} c/u`;
      lines.push(`• ${formatQty(item.quantity)} ${item.unit || 'unidad'} — ${item.item_name}${sku} · ${priceInfo} · ${formatCurrency(item.line_total)}${item.notes ? ` (${item.notes})` : ''}`);
    });
    if (order.pickup_at_naon === true) {
      lines.push('', `SUBTOTAL SIN DESCUENTO: ${formatCurrency(order.gross_total_amount || order.total_amount)}`);
      lines.push(`DESCUENTO NAÓN (${formatPercent(order.discount_percent_snapshot || NAON_DISCOUNT_PERCENT)}): − ${formatCurrency(order.discount_amount)}`);
    }
    lines.push('', `SUBTOTAL PEDIDO: ${formatCurrency(order.total_amount)}`);
    lines.push(`IVA 21%: ${formatCurrency(vatAmount(order.total_amount))}`);
    lines.push(`TOTAL CON IVA: ${formatCurrency(totalWithVat(order.total_amount))}`);
    if (number(order.monthly_billing_snapshot) > 0) {
      lines.push(`Tope ${formatPercent(order.budget_limit_percent_snapshot)}: ${formatCurrency(order.budget_limit_amount_snapshot)}`);
      lines.push(`Control: ${budgetStatusText(order.budget_status)}`);
    } else {
      lines.push('Control: facturación no configurada');
    }
    if (order.notes) lines.push('', `Observación: ${order.notes}`);
    return lines.join('\n');
  }


  // ---------------------------------------------------------------------------
  // Conciliación IVA de facturas vs. pedidos
  // ---------------------------------------------------------------------------

  function parseInvoiceMoneyInput(value) {
    const raw = String(value ?? '').trim().replace(/\s/g, '').replace(/\$/g, '');
    if (!raw) return null;
    let normalized = raw;
    const comma = normalized.lastIndexOf(',');
    const dot = normalized.lastIndexOf('.');
    if (comma >= 0 && dot >= 0) {
      if (comma > dot) normalized = normalized.replace(/\./g, '').replace(',', '.');
      else normalized = normalized.replace(/,/g, '');
    } else if (comma >= 0) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else if ((normalized.match(/\./g) || []).length > 1) {
      const parts = normalized.split('.');
      const decimals = parts.pop();
      normalized = `${parts.join('')}.${decimals}`;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function invoiceNetValue(invoice, vatRate = 21) {
    const subtotal = nullableNumber(invoice?.subtotal);
    const total = nullableNumber(invoice?.total_amount);
    if (subtotal != null && subtotal >= 0 && (total == null || subtotal <= total + 0.01)) {
      return { net: subtotal, source: 'pdf', gross: total };
    }
    if (total == null) return { net: null, source: 'missing', gross: null };
    const rate = Math.max(0, number(vatRate));
    return { net: rate > 0 ? total / (1 + rate / 100) : total, source: 'calculated', gross: total };
  }

  function invoiceVatDifferenceStatus(orderAmount, netAmount) {
    if (netAmount == null || orderAmount == null) return { status: 'partial', diff: null };
    const diff = netAmount - orderAmount;
    const tolerance = Math.max(1, moneyTolerance(orderAmount));
    if (Math.abs(diff) <= tolerance) return { status: 'ok', diff };
    return { status: diff > 0 ? 'over' : 'under', diff };
  }

  function invoiceVatStatusBadge(result) {
    if (result.status === 'ok') return '<span class="badge text-bg-success">Coincide</span>';
    if (result.status === 'over') return '<span class="badge text-bg-danger">Factura mayor</span>';
    if (result.status === 'under') return '<span class="badge text-bg-warning">Factura menor</span>';
    return '<span class="badge text-bg-secondary">Sin comparar</span>';
  }

  function openInvoiceVatReconciliation() {
    if (!isFullAdmin()) return;
    S.invoiceVatDefaultRate = Math.max(0, number(E.invoiceVatDefaultRate?.value || 21)) || 21;
    populateInvoiceVatOrderSelect(E.invoiceVatCalculatorOrderSelect, '');
    loadInvoiceVatBatchDraft();
    renderInvoiceVatCalculator();
    renderInvoiceVatBatch();
    renderInvoiceVatReconciliation();
    M.invoiceVatReconciliation.show();
  }

  function populateInvoiceVatOrderSelect(select, selectedId = '') {
    if (!select) return;
    const orders = [...S.orders].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    select.innerHTML = `<option value="">Sin pedido</option>${orders.map((order) => {
      const service = serviceById(order.service_id);
      const comparable = invoiceComparisonOrderTotal(order);
      const label = `${order.order_code} · ${service?.name || 'Servicio'} · Subtotal ${formatCurrency(comparable)} · c/IVA ${formatCurrency(totalWithVat(comparable))}`;
      return `<option value="${ea(order.id)}">${eh(label)}</option>`;
    }).join('')}`;
    select.value = selectedId || '';
  }

  function renderInvoiceVatCalculator() {
    if (!E.invoiceVatCalculatorResults) return;
    const gross = parseInvoiceMoneyInput(E.invoiceVatGrossInput.value);
    const rate = Math.max(0, number(E.invoiceVatRateInput.value));
    const net = gross == null ? null : (rate > 0 ? gross / (1 + rate / 100) : gross);
    const vat = gross == null || net == null ? null : gross - net;
    const order = S.orders.find((item) => item.id === E.invoiceVatCalculatorOrderSelect.value) || null;
    const orderAmount = order ? invoiceComparisonOrderTotal(order) : null;
    const compare = order && net != null ? invoiceVatDifferenceStatus(orderAmount, net) : { status: 'partial', diff: null };
    const diffText = compare.diff == null ? '—' : `${compare.diff > 0 ? '+' : ''}${formatCurrency(compare.diff)}`;
    E.invoiceVatCalculatorResults.innerHTML = `
      <div class="invoice-vat-result-card"><span>Con IVA</span><strong>${gross == null ? '—' : eh(formatCurrency(gross))}</strong></div>
      <div class="invoice-vat-result-card is-primary"><span>Sin IVA</span><strong>${net == null ? '—' : eh(formatCurrency(net))}</strong><small>Base comparable con el pedido</small></div>
      <div class="invoice-vat-result-card"><span>IVA incluido</span><strong>${vat == null ? '—' : eh(formatCurrency(vat))}</strong><small>${eh(formatPercent(rate))}</small></div>
      <div class="invoice-vat-result-card ${compare.status === 'ok' ? 'is-success' : (compare.status === 'partial' ? '' : 'is-danger')}"><span>${order ? `Pedido ${eh(order.order_code)}` : 'Comparación'}</span><strong>${order ? eh(formatCurrency(orderAmount)) : 'Elegí un pedido'}</strong>${order ? `<small>Total c/IVA: ${eh(formatCurrency(totalWithVat(orderAmount)))}</small>` : ''}<small>${order && net != null ? `Diferencia: ${eh(diffText)}${orderAmount > 0 ? ` · ${eh(((compare.diff / orderAmount) * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 }))}%` : ''}` : 'Opcional'}</small>${order && net != null ? `<div class="mt-2">${invoiceVatStatusBadge(compare)}</div>` : ''}</div>`;
  }

  async function copyInvoiceVatCalculation() {
    const gross = parseInvoiceMoneyInput(E.invoiceVatGrossInput.value);
    if (gross == null) return toast('Ingresá el importe de la factura.', 'error');
    const rate = Math.max(0, number(E.invoiceVatRateInput.value));
    const net = rate > 0 ? gross / (1 + rate / 100) : gross;
    const vat = gross - net;
    const order = S.orders.find((item) => item.id === E.invoiceVatCalculatorOrderSelect.value) || null;
    const lines = [`Factura con IVA: ${formatCurrency(gross)}`, `IVA (${formatPercent(rate)}): ${formatCurrency(vat)}`, `Importe sin IVA: ${formatCurrency(net)}`];
    if (order) {
      const orderAmount = invoiceComparisonOrderTotal(order);
      const diff = net - orderAmount;
      lines.push(`Pedido ${order.order_code} subtotal: ${formatCurrency(orderAmount)}`, `Pedido con IVA 21%: ${formatCurrency(totalWithVat(orderAmount))}`, `Diferencia: ${diff > 0 ? '+' : ''}${formatCurrency(diff)}`);
    }
    await copyText(lines.join('\n'));
  }

  function resetInvoiceVatCalculator() {
    E.invoiceVatGrossInput.value = '';
    E.invoiceVatRateInput.value = '21';
    E.invoiceVatCalculatorOrderSelect.value = '';
    renderInvoiceVatCalculator();
  }

  const INVOICE_VAT_BATCH_STORAGE_KEY = 'cleanit_invoice_vat_batch_v1';

  function invoiceVatBatchNewId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `vat-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function invoiceVatBatchDefaultRow(seed = {}) {
    return {
      id: seed.id || invoiceVatBatchNewId(),
      invoiceNumber: String(seed.invoiceNumber || ''),
      invoiceDate: String(seed.invoiceDate || ''),
      gross: seed.gross == null ? '' : String(seed.gross),
      vatRate: seed.vatRate == null ? String(S.invoiceVatDefaultRate || 21) : String(seed.vatRate),
      orderId: String(seed.orderId || ''),
      sourceInvoiceId: String(seed.sourceInvoiceId || '')
    };
  }

  function loadInvoiceVatBatchDraft() {
    if (S.invoiceVatBatchLoaded) return;
    S.invoiceVatBatchLoaded = true;
    try {
      const raw = localStorage.getItem(INVOICE_VAT_BATCH_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) S.invoiceVatBatchRows = parsed.map((row) => invoiceVatBatchDefaultRow(row));
    } catch (error) {
      console.warn('No se pudo recuperar la conciliación IVA guardada.', error);
      S.invoiceVatBatchRows = [];
    }
    if (!S.invoiceVatBatchRows.length) S.invoiceVatBatchRows = [invoiceVatBatchDefaultRow()];
  }

  function saveInvoiceVatBatchDraft() {
    try {
      localStorage.setItem(INVOICE_VAT_BATCH_STORAGE_KEY, JSON.stringify(S.invoiceVatBatchRows));
    } catch (error) {
      console.warn('No se pudo guardar la conciliación IVA localmente.', error);
    }
  }

  function invoiceVatBatchOrderOptions(selectedId = '') {
    const orders = [...S.orders].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return `<option value="">Sin pedido</option>${orders.map((order) => {
      const service = serviceById(order.service_id);
      const selected = order.id === selectedId ? ' selected' : '';
      const comparable = invoiceComparisonOrderTotal(order);
      return `<option value="${ea(order.id)}"${selected}>${eh(order.order_code)} · ${eh(service?.name || 'Servicio')} · ${eh(formatCurrency(comparable))}</option>`;
    }).join('')}`;
  }

  function invoiceVatBatchMetrics(row) {
    const gross = parseInvoiceMoneyInput(row.gross);
    const rate = Math.max(0, number(row.vatRate));
    const net = gross == null ? null : (rate > 0 ? gross / (1 + rate / 100) : gross);
    const vat = gross == null || net == null ? null : gross - net;
    const order = S.orders.find((item) => item.id === row.orderId) || null;
    const orderAmount = order ? invoiceComparisonOrderTotal(order) : null;
    const result = order && net != null ? invoiceVatDifferenceStatus(orderAmount, net) : { status: 'partial', diff: null };
    return { gross, rate, net, vat, order, orderAmount, result };
  }

  function renderInvoiceVatBatch() {
    if (!E.invoiceVatBatchBody) return;
    if (!S.invoiceVatBatchLoaded) loadInvoiceVatBatchDraft();
    E.invoiceVatBatchBody.innerHTML = S.invoiceVatBatchRows.map((row, index) => {
      const { gross, net, order, orderAmount, result } = invoiceVatBatchMetrics(row);
      const diff = result.diff == null ? '—' : `${result.diff > 0 ? '+' : ''}${formatCurrency(result.diff)}`;
      return `<tr data-invoice-vat-batch-row="${ea(row.id)}">
        <td class="invoice-vat-batch-index">${index + 1}</td>
        <td><input class="form-control form-control-sm" data-vat-batch-field="invoiceNumber" value="${ea(row.invoiceNumber)}" placeholder="Ej. 0016-00005501"></td>
        <td><input class="form-control form-control-sm" data-vat-batch-field="invoiceDate" type="date" value="${ea(row.invoiceDate)}"></td>
        <td><input class="form-control form-control-sm text-end" data-vat-batch-field="gross" inputmode="decimal" value="${ea(row.gross)}" placeholder="100.376,70"><div class="table-subtitle">${gross == null ? 'Ingresá el total' : `IVA incl.: ${eh(formatCurrency(gross))}`}</div></td>
        <td><div class="input-group input-group-sm"><input class="form-control text-end" data-vat-batch-field="vatRate" type="number" min="0" max="100" step="0.01" value="${ea(row.vatRate)}"><span class="input-group-text">%</span></div></td>
        <td><strong class="text-primary">${net == null ? '—' : eh(formatCurrency(net))}</strong><div class="table-subtitle">Base sin IVA</div></td>
        <td><select class="form-select form-select-sm" data-vat-batch-field="orderId">${invoiceVatBatchOrderOptions(row.orderId)}</select></td>
        <td><strong>${order ? eh(formatCurrency(orderAmount)) : '—'}</strong>${order ? `<div class="table-subtitle">c/IVA ${eh(formatCurrency(totalWithVat(orderAmount)))}</div>` : ''}</td>
        <td><strong class="${result.status === 'ok' ? 'text-success' : (result.status === 'partial' ? 'text-secondary' : 'text-danger')}">${eh(diff)}</strong>${order && net != null && orderAmount > 0 ? `<div class="table-subtitle">${eh(((result.diff / orderAmount) * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 }))}%</div>` : ''}</td>
        <td>${invoiceVatStatusBadge(result)}</td>
        <td><div class="d-flex gap-1 justify-content-end">${row.sourceInvoiceId ? `<button class="btn btn-outline-primary btn-sm" type="button" data-vat-batch-open-invoice="${ea(row.sourceInvoiceId)}" title="Abrir PDF de la factura"><i class="bi bi-file-earmark-pdf"></i></button>` : ''}<button class="btn btn-outline-danger btn-sm" type="button" data-vat-batch-delete="${ea(row.id)}" title="Quitar fila"><i class="bi bi-trash3"></i></button></div></td>
      </tr>`;
    }).join('');
    renderInvoiceVatBatchSummary();
  }

  function renderInvoiceVatBatchSummary() {
    if (!E.invoiceVatBatchSummary) return;
    const metrics = S.invoiceVatBatchRows.map(invoiceVatBatchMetrics);
    const valid = metrics.filter((item) => item.gross != null);
    const linked = valid.filter((item) => item.order && item.net != null);
    const grossTotal = valid.reduce((sum, item) => sum + number(item.gross), 0);
    const netTotal = valid.reduce((sum, item) => sum + number(item.net), 0);
    const orderTotal = linked.reduce((sum, item) => sum + number(item.orderAmount), 0);
    const diffTotal = linked.reduce((sum, item) => sum + number(item.result.diff), 0);
    const okCount = linked.filter((item) => item.result.status === 'ok').length;
    const diffCount = linked.filter((item) => ['over','under'].includes(item.result.status)).length;
    const unlinkedCount = valid.length - linked.length;
    E.invoiceVatBatchSummary.innerHTML = `
      <div class="invoice-vat-batch-kpi"><span>Facturas</span><strong>${valid.length}</strong><small>${linked.length} vinculadas · ${unlinkedCount} sin pedido</small></div>
      <div class="invoice-vat-batch-kpi"><span>Total con IVA</span><strong>${eh(formatCurrency(grossTotal))}</strong><small>Importes ingresados</small></div>
      <div class="invoice-vat-batch-kpi is-primary"><span>Total sin IVA</span><strong>${eh(formatCurrency(netTotal))}</strong><small>Base comparable</small></div>
      <div class="invoice-vat-batch-kpi"><span>Pedidos vinculados</span><strong>${eh(formatCurrency(orderTotal))}</strong><small>${linked.length} pedido${linked.length === 1 ? '' : 's'}</small></div>
      <div class="invoice-vat-batch-kpi ${Math.abs(diffTotal) <= Math.max(1, moneyTolerance(orderTotal)) ? 'is-success' : 'is-danger'}"><span>Diferencia total</span><strong>${diffTotal > 0 ? '+' : ''}${eh(formatCurrency(diffTotal))}</strong><small>${okCount} coinciden · ${diffCount} con diferencia</small></div>`;
  }

  function addInvoiceVatBatchRow(seed = {}) {
    if (!S.invoiceVatBatchLoaded) loadInvoiceVatBatchDraft();
    S.invoiceVatBatchRows.push(invoiceVatBatchDefaultRow(seed));
    saveInvoiceVatBatchDraft();
    renderInvoiceVatBatch();
    setTimeout(() => {
      const rows = E.invoiceVatBatchBody.querySelectorAll('[data-invoice-vat-batch-row]');
      const last = rows[rows.length - 1];
      last?.querySelector('[data-vat-batch-field="invoiceNumber"]')?.focus();
    }, 0);
  }

  function handleInvoiceVatBatchInput(event) {
    const field = event.target.closest('[data-vat-batch-field]');
    if (!field) return;
    const tr = field.closest('[data-invoice-vat-batch-row]');
    const row = S.invoiceVatBatchRows.find((item) => item.id === tr?.dataset.invoiceVatBatchRow);
    if (!row) return;
    row[field.dataset.vatBatchField] = field.value;
    saveInvoiceVatBatchDraft();
    // Para evitar perder el cursor, los inputs de texto se recalculan sin reconstruir toda la tabla.
    if (event.type === 'change' || field.dataset.vatBatchField === 'orderId') {
      renderInvoiceVatBatch();
    } else {
      updateInvoiceVatBatchComputedCells(tr, row);
      renderInvoiceVatBatchSummary();
    }
  }

  function updateInvoiceVatBatchComputedCells(tr, row) {
    if (!tr) return;
    const { net, order, orderAmount, result } = invoiceVatBatchMetrics(row);
    const cells = tr.querySelectorAll('td');
    if (cells[5]) cells[5].innerHTML = `<strong class="text-primary">${net == null ? '—' : eh(formatCurrency(net))}</strong><div class="table-subtitle">Base sin IVA</div>`;
    if (cells[7]) cells[7].innerHTML = `<strong>${order ? eh(formatCurrency(orderAmount)) : '—'}</strong>${order ? `<div class="table-subtitle">c/IVA ${eh(formatCurrency(totalWithVat(orderAmount)))}</div>` : ''}`;
    if (cells[8]) {
      const diff = result.diff == null ? '—' : `${result.diff > 0 ? '+' : ''}${formatCurrency(result.diff)}`;
      cells[8].innerHTML = `<strong class="${result.status === 'ok' ? 'text-success' : (result.status === 'partial' ? 'text-secondary' : 'text-danger')}">${eh(diff)}</strong>${order && net != null && orderAmount > 0 ? `<div class="table-subtitle">${eh(((result.diff / orderAmount) * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 }))}%</div>` : ''}`;
    }
    if (cells[9]) cells[9].innerHTML = invoiceVatStatusBadge(result);
  }

  async function handleInvoiceVatBatchClick(event) {
    const openButton = event.target.closest('[data-vat-batch-open-invoice]');
    if (openButton) {
      await openInvoicePdfById(openButton.dataset.vatBatchOpenInvoice, openButton);
      return;
    }
    const deleteButton = event.target.closest('[data-vat-batch-delete]');
    if (!deleteButton) return;
    const id = deleteButton.dataset.vatBatchDelete;
    S.invoiceVatBatchRows = S.invoiceVatBatchRows.filter((row) => row.id !== id);
    if (!S.invoiceVatBatchRows.length) S.invoiceVatBatchRows = [invoiceVatBatchDefaultRow()];
    saveInvoiceVatBatchDraft();
    renderInvoiceVatBatch();
    renderInvoiceVatReconciliation();
  }

  function clearInvoiceVatBatch() {
    const hasData = S.invoiceVatBatchRows.some((row) => row.invoiceNumber || row.gross || row.orderId);
    if (hasData && !confirm('¿Limpiar toda la conciliación múltiple?')) return;
    S.invoiceVatBatchRows = [invoiceVatBatchDefaultRow()];
    saveInvoiceVatBatchDraft();
    renderInvoiceVatBatch();
    E.invoiceVatBatchPastePanel.classList.add('d-none');
    E.invoiceVatBatchPasteInput.value = '';
  }

  function toggleInvoiceVatBatchPaste() {
    E.invoiceVatBatchPastePanel.classList.toggle('d-none');
    if (!E.invoiceVatBatchPastePanel.classList.contains('d-none')) E.invoiceVatBatchPasteInput.focus();
  }

  function normalizeInvoiceVatBatchDate(value) {
    const text = String(value || '').trim();
    if (!text) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const m = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (!m) return '';
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${year}-${month}-${day}`;
  }

  function importInvoiceVatBatchPaste() {
    const text = E.invoiceVatBatchPasteInput.value.trim();
    if (!text) return toast('Pegá primero el listado de facturas.', 'error');
    const imported = [];
    text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line) => {
      if (/factura/i.test(line) && /(importe|total|monto)/i.test(line)) return;
      let parts;
      if (line.includes('\t')) parts = line.split('\t');
      else if (line.includes(';')) parts = line.split(';');
      else if (line.includes('|')) parts = line.split('|');
      else parts = line.split(/\s{2,}/);
      parts = parts.map((part) => part.trim()).filter((part) => part !== '');
      if (parts.length < 2) return;
      const invoiceNumber = parts[0];
      let invoiceDate = '';
      let grossText = '';
      if (parts.length >= 3 && normalizeInvoiceVatBatchDate(parts[1])) {
        invoiceDate = normalizeInvoiceVatBatchDate(parts[1]);
        grossText = parts.slice(2).join(' ');
      } else {
        grossText = parts.slice(1).join(' ');
      }
      const gross = parseInvoiceMoneyInput(grossText);
      if (gross == null) return;
      imported.push(invoiceVatBatchDefaultRow({ invoiceNumber, invoiceDate, gross: grossText, vatRate: S.invoiceVatDefaultRate || 21 }));
    });
    if (!imported.length) return toast('No pude interpretar filas. Usá columnas: N° factura + importe, separadas por tabulación o punto y coma.', 'error');
    const existingHasData = S.invoiceVatBatchRows.some((row) => row.invoiceNumber || row.gross || row.orderId);
    S.invoiceVatBatchRows = existingHasData ? [...S.invoiceVatBatchRows, ...imported] : imported;
    saveInvoiceVatBatchDraft();
    renderInvoiceVatBatch();
    E.invoiceVatBatchPasteInput.value = '';
    E.invoiceVatBatchPastePanel.classList.add('d-none');
    toast(`${imported.length} factura${imported.length === 1 ? '' : 's'} agregada${imported.length === 1 ? '' : 's'} al lote.`, 'success');
  }

  async function copyInvoiceVatBatchSummary() {
    const usable = S.invoiceVatBatchRows.filter((row) => parseInvoiceMoneyInput(row.gross) != null || row.invoiceNumber || row.orderId);
    if (!usable.length) return toast('No hay facturas para copiar.', 'error');
    const header = ['Factura','Fecha','Con IVA','IVA','Sin IVA','Pedido','Valor pedido','Diferencia','Resultado'];
    const lines = ['CONCILIACIÓN IVA · FACTURAS VS PEDIDOS', header.join('\t')];
    let grossTotal = 0;
    let netTotal = 0;
    let orderTotal = 0;
    let diffTotal = 0;
    let linked = 0;
    usable.forEach((row) => {
      const { gross, rate, net, order, orderAmount, result } = invoiceVatBatchMetrics(row);
      if (gross != null) grossTotal += gross;
      if (net != null) netTotal += net;
      if (order && net != null) {
        linked += 1;
        orderTotal += number(orderAmount);
        diffTotal += number(result.diff);
      }
      const statusText = result.status === 'ok' ? 'Coincide' : result.status === 'over' ? 'Factura mayor' : result.status === 'under' ? 'Factura menor' : 'Sin comparar';
      lines.push([
        row.invoiceNumber || 'Sin número',
        row.invoiceDate || '',
        gross == null ? '' : formatCurrency(gross),
        formatPercent(rate),
        net == null ? '' : formatCurrency(net),
        order?.order_code || 'Sin pedido',
        order ? formatCurrency(orderAmount) : '',
        result.diff == null ? '' : `${result.diff > 0 ? '+' : ''}${formatCurrency(result.diff)}`,
        statusText
      ].join('\t'));
    });
    lines.push('', `TOTAL CON IVA\t${formatCurrency(grossTotal)}`, `TOTAL SIN IVA\t${formatCurrency(netTotal)}`, `TOTAL PEDIDOS VINCULADOS\t${formatCurrency(orderTotal)}`, `DIFERENCIA TOTAL\t${diffTotal > 0 ? '+' : ''}${formatCurrency(diffTotal)}`, `FACTURAS VINCULADAS\t${linked} de ${usable.length}`);
    await copyText(lines.join('\n'));
  }

  function invoiceVatBatchExportRows() {
    return S.invoiceVatBatchRows
      .filter((row) => parseInvoiceMoneyInput(row.gross) != null || row.invoiceNumber || row.orderId)
      .map((row, index) => {
        const { gross, rate, net, vat, order, orderAmount, result } = invoiceVatBatchMetrics(row);
        const service = order ? serviceById(order.service_id) : null;
        const diffPercent = orderAmount && result.diff != null ? (result.diff / orderAmount) * 100 : null;
        const statusText = result.status === 'ok'
          ? 'Coincide'
          : result.status === 'over'
            ? 'Factura mayor'
            : result.status === 'under'
              ? 'Factura menor'
              : 'Sin comparar';
        return {
          index: index + 1,
          invoiceNumber: row.invoiceNumber || 'Sin número',
          invoiceDate: row.invoiceDate || '',
          vatRate: rate,
          gross,
          vat,
          net,
          orderCode: order?.order_code || '',
          serviceName: service?.name || '',
          orderAmount,
          difference: result.diff,
          differencePercent: diffPercent,
          status: statusText
        };
      });
  }

  function invoiceVatBatchExportSummary(rows) {
    const valid = rows.filter((row) => row.gross != null);
    const linked = rows.filter((row) => row.orderCode && row.net != null);
    const grossTotal = valid.reduce((sum, row) => sum + number(row.gross), 0);
    const vatTotal = valid.reduce((sum, row) => sum + number(row.vat), 0);
    const netTotal = valid.reduce((sum, row) => sum + number(row.net), 0);
    const orderTotal = linked.reduce((sum, row) => sum + number(row.orderAmount), 0);
    const differenceTotal = linked.reduce((sum, row) => sum + number(row.difference), 0);
    const okCount = linked.filter((row) => row.status === 'Coincide').length;
    const differenceCount = linked.filter((row) => ['Factura mayor','Factura menor'].includes(row.status)).length;
    return {
      invoices: valid.length,
      linked: linked.length,
      unlinked: valid.length - linked.length,
      grossTotal,
      vatTotal,
      netTotal,
      orderTotal,
      differenceTotal,
      okCount,
      differenceCount
    };
  }

  function exportInvoiceVatBatchXlsx() {
    const rows = invoiceVatBatchExportRows();
    if (!rows.length) return toast('No hay facturas para exportar.', 'error');
    if (!window.XLSX) return toast('No se pudo cargar el generador de Excel. Revisá la conexión y volvé a intentar.', 'error');

    buttonBusy(E.invoiceVatBatchXlsxButton, true, 'Generando XLSX...');
    try {
      const summary = invoiceVatBatchExportSummary(rows);
      const detail = rows.map((row) => ({
        'N°': row.index,
        'Factura': row.invoiceNumber,
        'Fecha': row.invoiceDate,
        'IVA %': row.vatRate,
        'Importe con IVA': row.gross,
        'IVA incluido': row.vat,
        'Importe sin IVA': row.net,
        'Pedido': row.orderCode,
        'Servicio': row.serviceName,
        'Valor pedido': row.orderAmount,
        'Diferencia': row.difference,
        'Diferencia %': row.differencePercent,
        'Resultado': row.status
      }));
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(detail);
      ws['!cols'] = [
        { wch: 5 }, { wch: 22 }, { wch: 13 }, { wch: 10 }, { wch: 18 }, { wch: 18 },
        { wch: 18 }, { wch: 16 }, { wch: 34 }, { wch: 18 }, { wch: 18 }, { wch: 14 }, { wch: 18 }
      ];
      const moneyColumns = ['E','F','G','J','K'];
      moneyColumns.forEach((col) => {
        for (let r = 2; r <= detail.length + 1; r += 1) {
          const cell = ws[`${col}${r}`];
          if (cell && typeof cell.v === 'number') cell.z = '$ #,##0.00';
        }
      });
      for (let r = 2; r <= detail.length + 1; r += 1) {
        const vatCell = ws[`D${r}`];
        if (vatCell && typeof vatCell.v === 'number') vatCell.z = '0.00';
        const pctCell = ws[`L${r}`];
        if (pctCell && typeof pctCell.v === 'number') pctCell.z = '0.00';
      }
      XLSX.utils.book_append_sheet(wb, ws, 'Conciliación');

      const summaryData = [
        ['CONCILIACIÓN IVA · FACTURAS VS PEDIDOS', ''],
        ['Generado', new Date().toLocaleString('es-AR')],
        ['', ''],
        ['Facturas con importe', summary.invoices],
        ['Facturas vinculadas', summary.linked],
        ['Facturas sin pedido', summary.unlinked],
        ['Coinciden', summary.okCount],
        ['Con diferencia', summary.differenceCount],
        ['', ''],
        ['Total con IVA', summary.grossTotal],
        ['IVA incluido', summary.vatTotal],
        ['Total sin IVA', summary.netTotal],
        ['Total pedidos vinculados', summary.orderTotal],
        ['Diferencia total', summary.differenceTotal]
      ];
      const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
      wsSummary['!cols'] = [{ wch: 30 }, { wch: 24 }];
      [10,11,12,13,14].forEach((r) => {
        const cell = wsSummary[`B${r}`];
        if (cell && typeof cell.v === 'number') cell.z = '$ #,##0.00';
      });
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen');

      const stamp = localDateKey(new Date()).replaceAll('-', '');
      XLSX.writeFile(wb, `Conciliacion_IVA_CleanIt_${stamp}.xlsx`);
      toast(`Excel generado con ${rows.length} ${rows.length === 1 ? 'factura' : 'facturas'}.`, 'success');
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo generar el Excel.', 'error');
    } finally {
      buttonBusy(E.invoiceVatBatchXlsxButton, false);
    }
  }

  function exportInvoiceVatBatchPdf() {
    const rows = invoiceVatBatchExportRows();
    if (!rows.length) return toast('No hay facturas para exportar.', 'error');
    if (!window.jspdf?.jsPDF) return toast('No se pudo cargar el generador de PDF. Revisá la conexión y volvé a intentar.', 'error');

    buttonBusy(E.invoiceVatBatchPdfButton, true, 'Generando PDF...');
    try {
      const summary = invoiceVatBatchExportSummary(rows);
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const marginX = 10;
      const bottom = 10;
      const contentW = pageW - marginX * 2;
      let y = 10;
      let page = 1;

      const setFont = (style = 'normal', size = 8) => { doc.setFont('helvetica', style); doc.setFontSize(size); };
      const footer = () => {
        setFont('normal', 6.8);
        doc.setTextColor(120);
        doc.text(`Clean It · Conciliación IVA · Página ${page}`, marginX, pageH - 5);
        doc.text(pdfSafeText(new Date().toLocaleString('es-AR')), pageW - marginX, pageH - 5, { align: 'right' });
        doc.setTextColor(0);
      };
      const startPage = (continuation = false) => {
        if (page > 1) y = 10;
        doc.setFillColor(13, 110, 253);
        doc.roundedRect(marginX, y, 11, 11, 2, 2, 'F');
        setFont('bold', 7.5);
        doc.setTextColor(255);
        doc.text('CI', marginX + 5.5, y + 7.3, { align: 'center' });
        doc.setTextColor(0);
        setFont('bold', 15);
        doc.text(`CONCILIACIÓN IVA${continuation ? ' · CONTINUACIÓN' : ''}`, marginX + 15, y + 4.5);
        setFont('normal', 7.5);
        doc.setTextColor(105);
        doc.text('Facturas del proveedor vs. pedidos Clean It · comparación sobre valores sin IVA', marginX + 15, y + 9.2);
        doc.setTextColor(0);
        y += 16;
      };
      const addNewPage = () => {
        footer();
        doc.addPage();
        page += 1;
        startPage(true);
        drawHeader();
      };

      const cols = [
        { key: 'invoice', label: 'FACTURA', x: marginX, w: 36, align: 'left' },
        { key: 'date', label: 'FECHA', x: marginX + 36, w: 20, align: 'left' },
        { key: 'gross', label: 'CON IVA', x: marginX + 56, w: 31, align: 'right' },
        { key: 'net', label: 'SIN IVA', x: marginX + 87, w: 31, align: 'right' },
        { key: 'order', label: 'PEDIDO / SERVICIO', x: marginX + 118, w: 62, align: 'left' },
        { key: 'orderAmount', label: 'VALOR PEDIDO', x: marginX + 180, w: 32, align: 'right' },
        { key: 'difference', label: 'DIFERENCIA', x: marginX + 212, w: 31, align: 'right' },
        { key: 'status', label: 'RESULTADO', x: marginX + 243, w: contentW - 243, align: 'left' }
      ];
      const drawHeader = () => {
        doc.setFillColor(244, 247, 251);
        doc.rect(marginX, y, contentW, 8, 'F');
        setFont('bold', 6.7);
        doc.setTextColor(85);
        cols.forEach((col) => {
          const tx = col.align === 'right' ? col.x + col.w - 2 : col.x + 2;
          doc.text(col.label, tx, y + 5.2, { align: col.align === 'right' ? 'right' : 'left' });
        });
        doc.setTextColor(0);
        y += 8;
      };

      startPage(false);
      setFont('bold', 8.5);
      doc.text(`Facturas: ${summary.invoices}`, marginX, y);
      doc.text(`Vinculadas: ${summary.linked}`, marginX + 34, y);
      doc.text(`Coinciden: ${summary.okCount}`, marginX + 72, y);
      doc.text(`Con diferencia: ${summary.differenceCount}`, marginX + 108, y);
      y += 6;
      setFont('normal', 8);
      doc.text(`Total con IVA: ${pdfMoney(summary.grossTotal)}`, marginX, y);
      doc.text(`Total sin IVA: ${pdfMoney(summary.netTotal)}`, marginX + 58, y);
      doc.text(`Pedidos: ${pdfMoney(summary.orderTotal)}`, marginX + 119, y);
      doc.text(`Diferencia total: ${summary.differenceTotal > 0 ? '+' : ''}${pdfMoney(summary.differenceTotal)}`, marginX + 174, y);
      y += 8;
      drawHeader();

      rows.forEach((row) => {
        const orderText = row.orderCode ? `${row.orderCode}${row.serviceName ? `\n${row.serviceName}` : ''}` : 'Sin pedido';
        const grossText = row.gross == null ? '—' : `${pdfMoney(row.gross)}\nIVA ${formatPercent(row.vatRate)}`;
        const netText = row.net == null ? '—' : pdfMoney(row.net);
        const orderAmountText = row.orderAmount == null ? '—' : pdfMoney(row.orderAmount);
        const diffText = row.difference == null ? '—' : `${row.difference > 0 ? '+' : ''}${pdfMoney(row.difference)}${row.differencePercent == null ? '' : `\n${row.differencePercent.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%`}`;
        const values = [row.invoiceNumber, row.invoiceDate || '—', grossText, netText, orderText, orderAmountText, diffText, row.status];
        const lineArrays = values.map((value, i) => doc.splitTextToSize(pdfSafeText(value), cols[i].w - 4));
        const maxLines = Math.max(...lineArrays.map((arr) => arr.length));
        const rowH = Math.max(10, maxLines * 3.8 + 4);
        if (y + rowH > pageH - bottom - 7) addNewPage();
        doc.setDrawColor(232);
        cols.slice(1).forEach((col) => doc.line(col.x, y, col.x, y + rowH));
        setFont('normal', 7.2);
        lineArrays.forEach((lines, i) => {
          const col = cols[i];
          const align = col.align === 'right' ? 'right' : 'left';
          const tx = align === 'right' ? col.x + col.w - 2 : col.x + 2;
          if (i === 7) {
            if (row.status === 'Coincide') doc.setTextColor(20, 120, 70);
            else if (row.status === 'Sin comparar') doc.setTextColor(100);
            else doc.setTextColor(190, 55, 55);
            doc.setFont('helvetica', 'bold');
          } else {
            doc.setTextColor(25);
            doc.setFont('helvetica', i === 0 || i === 3 ? 'bold' : 'normal');
          }
          doc.text(lines, tx, y + 4.8, { align });
        });
        doc.setTextColor(0);
        doc.setDrawColor(220);
        doc.line(marginX, y + rowH, pageW - marginX, y + rowH);
        y += rowH;
      });

      footer();
      const stamp = localDateKey(new Date()).replaceAll('-', '');
      doc.save(`Conciliacion_IVA_CleanIt_${stamp}.pdf`);
      toast(`PDF generado con ${rows.length} ${rows.length === 1 ? 'factura' : 'facturas'}.`, 'success');
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo generar el PDF.', 'error');
    } finally {
      buttonBusy(E.invoiceVatBatchPdfButton, false);
    }
  }

  function handleInvoiceVatDefaultRateChange() {
    S.invoiceVatDefaultRate = Math.max(0, number(E.invoiceVatDefaultRate.value));
    renderInvoiceVatReconciliation();
  }

  function invoiceVatBatchHasSourceInvoice(invoiceId) {
    if (!invoiceId) return false;
    if (!S.invoiceVatBatchLoaded) loadInvoiceVatBatchDraft();
    return S.invoiceVatBatchRows.some((row) => row.sourceInvoiceId === invoiceId);
  }

  function addLoadedInvoiceToVatBatch(invoiceId, orderId) {
    const invoice = invoiceById(invoiceId);
    if (!invoice) return false;
    if (!orderId) {
      toast('Elegí y vinculá un pedido antes de añadir la factura a la conciliación.', 'error');
      return false;
    }
    if (!S.invoiceVatBatchLoaded) loadInvoiceVatBatchDraft();
    if (invoiceVatBatchHasSourceInvoice(invoiceId)) {
      toast('Esta factura ya está incluida en la conciliación múltiple.', 'info');
      return false;
    }
    const seed = invoiceVatBatchDefaultRow({
      invoiceNumber: invoice.invoice_number || invoice.file_name || '',
      invoiceDate: invoice.invoice_date || '',
      gross: invoice.total_amount == null ? '' : invoice.total_amount,
      vatRate: E.invoiceVatDefaultRate?.value || S.invoiceVatDefaultRate || 21,
      orderId,
      sourceInvoiceId: invoice.id
    });
    const onlyBlank = S.invoiceVatBatchRows.length === 1 && !S.invoiceVatBatchRows[0].invoiceNumber && !S.invoiceVatBatchRows[0].gross && !S.invoiceVatBatchRows[0].orderId && !S.invoiceVatBatchRows[0].sourceInvoiceId;
    if (onlyBlank) S.invoiceVatBatchRows = [seed];
    else S.invoiceVatBatchRows.push(seed);
    saveInvoiceVatBatchDraft();
    renderInvoiceVatBatch();
    renderInvoiceVatReconciliation();
    toast(`Factura ${invoice.invoice_number || invoice.file_name} añadida a la conciliación.`, 'success');
    return true;
  }

  function renderInvoiceVatReconciliation() {
    if (!E.invoiceVatReconciliationBody) return;
    const rate = Math.max(0, number(E.invoiceVatDefaultRate.value || S.invoiceVatDefaultRate || 21));
    E.invoiceVatEmptyState.classList.toggle('d-none', S.invoices.length > 0);
    E.invoiceVatReconciliationBody.innerHTML = S.invoices.map((invoice) => {
      const { net, source, gross } = invoiceNetValue(invoice, rate);
      const order = S.orders.find((item) => item.id === invoice.matched_order_id) || null;
      const orderAmount = order ? invoiceComparisonOrderTotal(order) : null;
      const result = order ? invoiceVatDifferenceStatus(orderAmount, net) : { status: 'partial', diff: null };
      const difference = result.diff == null ? '—' : `${result.diff > 0 ? '+' : ''}${formatCurrency(result.diff)}`;
      const options = `<option value="">Sin pedido</option>${[...S.orders].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).map((candidate) => {
        const service = serviceById(candidate.service_id);
        const comparable = invoiceComparisonOrderTotal(candidate);
        return `<option value="${ea(candidate.id)}" ${candidate.id === invoice.matched_order_id ? 'selected' : ''}>${eh(candidate.order_code)} · ${eh(service?.name || 'Servicio')} · ${eh(formatCurrency(comparable))}</option>`;
      }).join('')}`;
      const sourceLabel = source === 'pdf' ? 'Subtotal leído' : (source === 'calculated' ? `Calculado al ${formatPercent(rate)}` : 'No disponible');
      const invoiceDate = invoice.invoice_date ? new Intl.DateTimeFormat('es-AR').format(new Date(`${invoice.invoice_date}T12:00:00`)) : 'No detectada';
      return `<tr data-invoice-vat-row="${ea(invoice.id)}">
        <td><strong>${eh(invoice.invoice_number || invoice.file_name)}</strong><div class="table-subtitle">${eh(invoice.supplier_name || 'Proveedor')}</div></td>
        <td>${eh(invoiceDate)}</td>
        <td><strong>${gross == null ? 'No leído' : eh(formatCurrency(gross))}</strong></td>
        <td><strong class="text-primary">${net == null ? 'No leído' : eh(formatCurrency(net))}</strong><div class="table-subtitle">${eh(sourceLabel)}</div></td>
        <td><select class="form-select form-select-sm invoice-vat-order-select" data-invoice-vat-order="${ea(invoice.id)}">${options}</select></td>
        <td><strong>${order ? eh(formatCurrency(orderAmount)) : '—'}</strong>${order ? `<div class="table-subtitle">c/IVA ${eh(formatCurrency(totalWithVat(orderAmount)))}</div>` : ''}</td>
        <td><strong class="${result.status === 'ok' ? 'text-success' : (result.status === 'partial' ? 'text-secondary' : 'text-danger')}">${eh(difference)}</strong></td>
        <td>${invoiceVatStatusBadge(result)}</td>
        <td><div class="d-flex flex-wrap gap-1 justify-content-end"><button class="btn btn-outline-secondary btn-sm fw-bold" type="button" data-invoice-vat-open="${ea(invoice.id)}" title="Abrir PDF"><i class="bi bi-file-earmark-pdf me-1"></i>PDF</button><button class="btn btn-outline-primary btn-sm fw-bold" type="button" data-invoice-vat-save="${ea(invoice.id)}"><i class="bi bi-link-45deg me-1"></i>Vincular</button><button class="btn ${invoiceVatBatchHasSourceInvoice(invoice.id) ? 'btn-success' : 'btn-primary'} btn-sm fw-bold" type="button" data-invoice-vat-add="${ea(invoice.id)}" ${invoiceVatBatchHasSourceInvoice(invoice.id) ? 'disabled' : ''} title="Añadir al lote superior de conciliación"><i class="bi ${invoiceVatBatchHasSourceInvoice(invoice.id) ? 'bi-check2' : 'bi-plus-lg'} me-1"></i>${invoiceVatBatchHasSourceInvoice(invoice.id) ? 'Añadida' : 'Añadir'}</button></div></td>
      </tr>`;
    }).join('');
  }

  function handleInvoiceVatTableChange(event) {
    const select = event.target.closest('[data-invoice-vat-order]');
    if (!select) return;
    const invoiceId = select.dataset.invoiceVatOrder;
    const row = select.closest('[data-invoice-vat-row]');
    const invoice = invoiceById(invoiceId);
    if (!invoice || !row) return;
    const rate = Math.max(0, number(E.invoiceVatDefaultRate.value || 21));
    const { net } = invoiceNetValue(invoice, rate);
    const order = S.orders.find((item) => item.id === select.value) || null;
    const orderAmount = order ? invoiceComparisonOrderTotal(order) : null;
    const result = order ? invoiceVatDifferenceStatus(orderAmount, net) : { status: 'partial', diff: null };
    const cells = row.querySelectorAll('td');
    if (cells[5]) cells[5].innerHTML = `<strong>${order ? eh(formatCurrency(orderAmount)) : '—'}</strong>${order ? `<div class="table-subtitle">c/IVA ${eh(formatCurrency(totalWithVat(orderAmount)))}</div>` : ''}`;
    if (cells[6]) cells[6].innerHTML = `<strong class="${result.status === 'ok' ? 'text-success' : (result.status === 'partial' ? 'text-secondary' : 'text-danger')}">${result.diff == null ? '—' : eh(`${result.diff > 0 ? '+' : ''}${formatCurrency(result.diff)}`)}</strong>`;
    if (cells[7]) cells[7].innerHTML = invoiceVatStatusBadge(result);
  }

  async function handleInvoiceVatTableClick(event) {
    const openButton = event.target.closest('[data-invoice-vat-open]');
    if (openButton) {
      await openInvoicePdfById(openButton.dataset.invoiceVatOpen, openButton);
      return;
    }

    const addButton = event.target.closest('[data-invoice-vat-add]');
    if (addButton) {
      const invoiceId = addButton.dataset.invoiceVatAdd;
      const row = addButton.closest('[data-invoice-vat-row]');
      const select = row?.querySelector('[data-invoice-vat-order]');
      const orderId = select?.value || '';
      if (!orderId) return toast('Elegí un pedido antes de añadir esta factura a la conciliación.', 'error');
      const invoice = invoiceById(invoiceId);
      if (!invoice) return;
      if (invoice.matched_order_id !== orderId) {
        const linkButton = row?.querySelector('[data-invoice-vat-save]');
        const saved = await saveInvoiceVatMatch(invoiceId, orderId, linkButton || addButton);
        if (!saved) return;
      }
      addLoadedInvoiceToVatBatch(invoiceId, orderId);
      return;
    }

    const button = event.target.closest('[data-invoice-vat-save]');
    if (!button) return;
    const invoiceId = button.dataset.invoiceVatSave;
    const row = button.closest('[data-invoice-vat-row]');
    const select = row?.querySelector('[data-invoice-vat-order]');
    if (!select) return;
    await saveInvoiceVatMatch(invoiceId, select.value || null, button);
  }

  async function saveInvoiceVatMatch(invoiceId, orderId, button) {
    const invoice = invoiceById(invoiceId);
    if (!invoice) return;
    buttonBusy(button, true, 'Guardando...');
    try {
      let comparison;
      let status;
      if (orderId) {
        const order = S.orders.find((item) => item.id === orderId);
        if (!order) throw new Error('El pedido seleccionado ya no existe.');
        comparison = compareInvoiceAgainstOrder(invoice, order);
        status = comparison.status;
      } else {
        status = invoice.extracted_text?.trim() ? 'sin_match' : 'sin_lectura';
        comparison = emptyInvoiceComparison(status);
        Object.assign(comparison, invoiceExtractionMetaFrom(invoice));
      }
      const update = { matched_order_id: orderId, match_method: orderId ? 'manual' : 'sin_match', match_score: orderId ? 100 : 0, comparison_status: status, comparison_summary: comparison, reviewed: false };
      const { data, error } = await S.sb.from('supplier_invoices').update(update).eq('id', invoice.id).select('*').single();
      if (error) throw error;
      replaceInvoiceState(data);
      renderInvoices();
      renderInvoiceVatReconciliation();
      toast(orderId ? 'Factura vinculada al pedido.' : 'Vinculación eliminada.', 'success');
      return data;
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo vincular la factura.', 'error');
      return null;
    } finally {
      buttonBusy(button, false);
    }
  }

  // ---------------------------------------------------------------------------
  // Control de facturas de proveedor
  // ---------------------------------------------------------------------------

  const INVOICE_BUCKET = 'supplier-invoices';
  const INVOICE_MAX_FILE_SIZE = 20 * 1024 * 1024;
  const INVOICE_MATCH_THRESHOLD = 50;
  const INVOICE_MONEY_TOLERANCE_PERCENT = 0.5;

  const INVOICE_STATUS_LABELS = {
    pendiente: 'Pendiente',
    coincide: 'Coincide',
    diferencias: 'Con diferencias',
    parcial: 'Comparación parcial',
    sin_match: 'Sin pedido vinculado',
    sin_lectura: 'Sin lectura de texto'
  };

  function invoiceById(id) {
    return S.invoices.find((item) => item.id === id) || null;
  }

  function invoiceStatusClass(status) {
    return ({
      coincide: 'success',
      diferencias: 'danger',
      parcial: 'warning',
      sin_match: 'secondary',
      sin_lectura: 'dark',
      pendiente: 'info'
    })[status] || 'secondary';
  }

  function invoiceMethodLabel(method) {
    if (method === 'manual') return 'Vinculación manual';
    if (method === 'automatico') return 'Vinculación automática';
    return 'Sin vincular';
  }

  function invoiceHasPrintedOrderReferenceMatch(invoice) {
    const summary = invoice?.comparison_summary && typeof invoice.comparison_summary === 'object'
      ? invoice.comparison_summary
      : {};
    return Boolean(summary.printed_reference_match && summary.order_reference_detected && invoice?.matched_order_id);
  }

  async function refreshInvoicesData() {
    buttonBusy(E.refreshInvoicesButton, true, 'Actualizando...');
    try {
      await refreshAdmin(false);
      renderInvoices();
      toast('Facturas actualizadas.', 'success');
    } finally {
      buttonBusy(E.refreshInvoicesButton, false);
    }
  }

  function effectiveInvoiceStatus(invoice) {
    const order = S.orders.find((item) => item.id === invoice.matched_order_id);
    return order ? compareInvoiceAgainstOrder(invoice, order).status : invoice.comparison_status;
  }

  function renderInvoices() {
    if (!isFullAdmin() || !E.invoiceTableBody) return;
    if (S.invoiceLoadError) showInvoiceModuleError(invoiceModuleErrorMessage(S.invoiceLoadError));
    else hideInvoiceModuleError();
    const existingIds = new Set(S.invoices.map((invoice) => invoice.id));
    [...S.invoiceSelected].forEach((id) => { if (!existingIds.has(id)) S.invoiceSelected.delete(id); });
    const query = normalize(E.invoiceSearch?.value || '');
    const status = E.invoiceStatusFilter?.value || '';
    const statusById = new Map(S.invoices.map((invoice) => [invoice.id, effectiveInvoiceStatus(invoice)]));
    const filtered = S.invoices.filter((invoice) => {
      const order = S.orders.find((item) => item.id === invoice.matched_order_id);
      const service = order ? serviceById(order.service_id) : null;
      const haystack = normalize(`${invoice.invoice_number || ''} ${invoice.file_name || ''} ${invoice.supplier_name || ''} ${invoice.supplier_tax_id || ''} ${order?.order_code || ''} ${service?.name || ''}`);
      return (!query || haystack.includes(query)) && (!status || statusById.get(invoice.id) === status);
    });

    const total = S.invoices.length;
    const ok = S.invoices.filter((item) => statusById.get(item.id) === 'coincide').length;
    const differences = S.invoices.filter((item) => ['diferencias', 'parcial'].includes(statusById.get(item.id))).length;
    const unmatched = S.invoices.filter((item) => ['sin_match', 'sin_lectura', 'pendiente'].includes(statusById.get(item.id))).length;
    E.invoiceKpiTotal.textContent = String(total);
    E.invoiceKpiOk.textContent = String(ok);
    E.invoiceKpiDifferences.textContent = String(differences);
    E.invoiceKpiUnmatched.textContent = String(unmatched);
    E.invoiceResultsCaption.textContent = `${filtered.length} ${filtered.length === 1 ? 'factura' : 'facturas'}`;

    E.invoiceTableBody.innerHTML = filtered.map((invoice) => {
      const order = S.orders.find((item) => item.id === invoice.matched_order_id);
      const service = order ? serviceById(order.service_id) : null;
      const score = Math.max(0, Math.min(100, number(invoice.match_score)));
      const effectiveStatus = statusById.get(invoice.id) || invoice.comparison_status;
      const invoiceTitle = invoice.invoice_number ? `Factura ${invoice.invoice_number}` : invoice.file_name;
      const supplier = invoice.supplier_name || 'Proveedor no identificado';
      const invoiceDate = invoice.invoice_date ? new Intl.DateTimeFormat('es-AR').format(new Date(`${invoice.invoice_date}T12:00:00`)) : 'Fecha no detectada';
      const amount = invoice.total_amount == null ? 'Importe no detectado' : formatCurrency(invoice.total_amount);
      const selected = S.invoiceSelected.has(invoice.id);
      const liveComparison = order ? compareInvoiceAgainstOrder(invoice, order) : null;
      return `<tr class="invoice-row ${invoice.reviewed ? 'is-reviewed ' : ''}${selected ? 'is-selected' : ''}">
        <td class="invoice-select-col"><input class="form-check-input" type="checkbox" data-invoice-select="${ea(invoice.id)}" ${selected ? 'checked' : ''} aria-label="Seleccionar ${ea(invoiceTitle)}"></td>
        <td><div class="order-code">${eh(invoiceTitle)}</div><div class="order-date">${eh(invoice.file_name)}</div></td>
        <td><div class="order-service">${eh(supplier)}</div><div class="table-subtitle">${eh(invoiceDate)}${invoice.supplier_tax_id ? ` · CUIT ${eh(invoice.supplier_tax_id)}` : ''}</div></td>
        <td><strong>${eh(amount)}</strong><div class="table-subtitle">Total con IVA</div>${invoice.subtotal != null ? `<div class="invoice-amount-sub">Subtotal: <strong>${eh(formatCurrency(invoice.subtotal))}</strong>${invoice.tax_amount != null ? ` · IVA: ${eh(formatCurrency(invoice.tax_amount))}` : ''}</div>` : ''}<div class="table-subtitle">${number(invoice.pdf_page_count)} ${number(invoice.pdf_page_count) === 1 ? 'página' : 'páginas'}</div></td>
        <td>${order ? `<div class="order-code">${eh(order.order_code)}</div><div class="table-subtitle">${eh(service?.name || 'Servicio eliminado')} · ${eh(orderAccountingPeriodKey(order) ? formatAccountingPeriod(orderAccountingPeriodKey(order)) : 'Sin mes')}</div><div class="invoice-order-amounts">Subtotal: <strong>${eh(formatCurrency(liveComparison?.order_total ?? order.total_amount))}</strong> · c/IVA: <strong>${eh(formatCurrency(totalWithVat(liveComparison?.order_total ?? order.total_amount)))}</strong></div>${invoicePriceReference(order) ? '<span class="badge text-bg-info mt-1"><i class="bi bi-clock-history me-1"></i>Lista histórica aplicada</span>' : ''}${invoiceHasPrintedOrderReferenceMatch(invoice) ? '<span class="badge text-bg-primary mt-1 ms-1"><i class="bi bi-link-45deg me-1"></i>Detectado en factura</span>' : ''}` : '<span class="text-secondary">Sin vincular</span>'}</td>
        <td><div class="invoice-confidence"><strong>${Math.round(score)}%</strong><div class="invoice-confidence-track"><span style="width:${score}%"></span></div><small>${eh(invoiceMethodLabel(invoice.match_method))}</small></div></td>
        <td><span class="badge text-bg-${invoiceStatusClass(effectiveStatus)}">${eh(INVOICE_STATUS_LABELS[effectiveStatus] || effectiveStatus)}</span>${renderInvoiceDifferenceMini(liveComparison)}</td>
        <td>${invoice.reviewed ? '<span class="invoice-reviewed"><i class="bi bi-check2-circle"></i> Revisada</span>' : '<span class="text-secondary">Pendiente</span>'}</td>
        <td><div class="action-group"><button class="btn btn-outline-primary" type="button" title="Ver control" data-invoice-open="${ea(invoice.id)}"><i class="bi bi-eye"></i></button><button class="btn btn-outline-danger" type="button" title="Eliminar factura" data-invoice-delete="${ea(invoice.id)}"><i class="bi bi-trash3"></i></button></div></td>
      </tr>`;
    }).join('') || '<tr><td colspan="9"><div class="empty-inline">No hay facturas que coincidan con los filtros.</div></td></tr>';
    renderInvoiceSelectionToolbar(filtered);
  }

  function invoiceFinancialDifferences(summary) {
    const net = summary.order_total;
    const gross = net == null ? null : totalWithVat(net);
    const invoiceNet = summary.invoice_total;
    const invoiceGross = summary.invoice_document_total;
    const fmt = value => value == null ? 'No leído' : eh(formatCurrency(value));
    const diff = (a,b) => a == null || b == null ? 'No calculada' : eh(formatSignedCurrency(roundMoney(b-a)));
    const row = (label,a,b) => `<div class="invoice-financial-row"><strong>${label}</strong><span>Pedido ${fmt(a)} · Factura ${fmt(b)}</span><b>Δ ${diff(a,b)}</b></div>`;
    return row(summary.invoice_comparison_basis === 'subtotal_estimated' ? 'Sin IVA (factura estimada)' : 'Sin IVA',net,invoiceNet) + row('Total con IVA',gross,invoiceGross);
  }

  function renderInvoiceDifferenceMini(summary) {
    if (!summary) return '';
    const totalLine = invoiceFinancialDifferences(summary);
    const differences = (summary.rows || []).filter((row) => row.result === 'difference').slice(0, 3);
    const detail = differences.map((row) => `<div><strong>${eh(row.item_name || row.sku || 'Artículo')}</strong><span>Pedido ${row.order_unit_price == null ? '—' : eh(formatCurrency(row.order_unit_price))} · Factura ${row.invoice_unit_price == null ? 'No leído' : eh(formatCurrency(row.invoice_unit_price))}</span></div>`).join('');
    return `<div class="invoice-difference-mini"><div class="invoice-difference-total">${totalLine}</div>${detail}${number(summary.difference_count) > 3 ? `<small>+ ${number(summary.difference_count) - 3} diferencias más</small>` : ''}</div>`;
  }

  function renderInvoiceSelectionToolbar(filtered = []) {
    const selectedCount = S.invoiceSelected.size;
    E.invoiceSelectionToolbar.classList.toggle('d-none', selectedCount === 0);
    E.invoiceSelectedCount.textContent = String(selectedCount);
    E.deleteSelectedInvoicesButton.disabled = selectedCount === 0;
    const visibleIds = filtered.map((invoice) => invoice.id);
    const visibleSelected = visibleIds.filter((id) => S.invoiceSelected.has(id)).length;
    E.invoiceSelectAll.checked = visibleIds.length > 0 && visibleSelected === visibleIds.length;
    E.invoiceSelectAll.indeterminate = visibleSelected > 0 && visibleSelected < visibleIds.length;
    E.invoiceSelectAll.disabled = visibleIds.length === 0;
  }

  function handleInvoiceSelectionChange(event) {
    const checkbox = event.target.closest('[data-invoice-select]');
    if (!checkbox) return;
    if (checkbox.checked) S.invoiceSelected.add(checkbox.dataset.invoiceSelect);
    else S.invoiceSelected.delete(checkbox.dataset.invoiceSelect);
    renderInvoices();
  }

  function toggleVisibleInvoiceSelections() {
    const query = normalize(E.invoiceSearch?.value || '');
    const status = E.invoiceStatusFilter?.value || '';
    const visible = S.invoices.filter((invoice) => {
      const order = S.orders.find((item) => item.id === invoice.matched_order_id);
      const service = order ? serviceById(order.service_id) : null;
      const haystack = normalize(`${invoice.invoice_number || ''} ${invoice.file_name || ''} ${invoice.supplier_name || ''} ${invoice.supplier_tax_id || ''} ${order?.order_code || ''} ${service?.name || ''}`);
      return (!query || haystack.includes(query)) && (!status || effectiveInvoiceStatus(invoice) === status);
    });
    visible.forEach((invoice) => {
      if (E.invoiceSelectAll.checked) S.invoiceSelected.add(invoice.id);
      else S.invoiceSelected.delete(invoice.id);
    });
    renderInvoices();
  }

  function clearInvoiceSelection() {
    S.invoiceSelected.clear();
    renderInvoices();
  }

  function selectedInvoiceExportRows() {
    return S.invoices.filter(invoice => S.invoiceSelected.has(invoice.id)).map(invoice => {
      const order = S.orders.find(item => item.id === invoice.matched_order_id);
      const summary = order ? compareInvoiceAgainstOrder(invoice, order) : null;
      const net = nullableNumber(summary?.order_total);
      const expected = net == null ? null : totalWithVat(net);
      const actual = nullableNumber(invoice.total_amount);
      const delta = expected == null || actual == null ? null : roundMoney(actual - expected);
      const status = INVOICE_STATUS_LABELS[summary?.status || invoice.comparison_status] || 'Pendiente';
      const fmt = v => v == null ? 'No leído / no disponible' : formatCurrency(v);
      const qty = v => v == null ? 'No leído' : String(v);
      const notes = [];
      if (!order) notes.push(invoice.matched_order_id ? 'Pedido vinculado no disponible en los datos cargados.' : 'Sin pedido asignado.');
      if (actual == null) notes.push('Total de factura no leído.');
      if (summary?.invoice_price_reference_active) notes.push(`Lista histórica: ${summary.invoice_price_reference_source || 'aplicada'}. Pedido original con IVA: ${fmt(totalWithVat(summary.order_total_original))}.`);
      for (const line of summary?.rows || []) {
        if (line.result === 'ok') continue;
        const issues = [...(line.issues || []), ...(line.notes || [])];
        notes.push(`${line.item_name || line.sku || 'Artículo'}${line.sku ? ` (${line.sku})` : ''}\nPrecio unitario sin IVA: Pedido ${fmt(line.order_unit_price)} / Factura ${fmt(line.invoice_unit_price)}${line.order_quantity !== line.invoice_quantity ? `\nCantidad: Pedido ${qty(line.order_quantity)} / Factura ${qty(line.invoice_quantity)}` : ''}\nImporte línea sin IVA: Pedido ${fmt(line.order_line_total)} / Factura ${fmt(line.invoice_line_total)}${issues.length ? `\n${issues.join('; ')}` : ''}`);
      }
      if (delta != null && delta !== 0 && !notes.length) notes.push('Diferencia de total sin detalle de artículos detectado.');
      return { invoice: invoice.invoice_number || invoice.file_name || 'Sin número', date: invoice.invoice_date || '', supplier: invoice.supplier_name || '', order: order?.order_code || (invoice.matched_order_id ? 'Pedido vinculado no disponible' : 'Sin pedido asignado'), hasOrderLink: Boolean(invoice.matched_order_id), service: order ? serviceById(order.service_id)?.name || '' : '', period: order ? orderAccountingPeriodKey(order) || '' : '', expected, actual, delta, status, notes: notes.join('\n\n') || 'Sin diferencias de artículos detectadas.' };
    });
  }

  function exportSelectedInvoices(format) {
    if (!isFullAdmin()) return;
    const includeNotes = E.invoiceExportObservations.checked;
    const button = format === 'pdf' ? E.exportSelectedInvoicesPdf : E.exportSelectedInvoicesXlsx;
    if (!S.invoiceSelected.size) return toast('Seleccioná al menos una factura.', 'error');
    if (format === 'pdf' ? !window.jspdf?.jsPDF : !window.XLSX) return toast('No se pudo cargar el generador. Revisá la conexión.', 'error');
    buttonBusy(button, true, 'Generando...');
    try {
      const rows = selectedInvoiceExportRows();
      if (!rows.length) return toast('No hay facturas seleccionadas.', 'error');
      const stamp = localDateKey(new Date()).replaceAll('-', '');
      const file = `Control_Facturas_CleanIt_${stamp}`;
      if (format === 'xlsx') {
        const header = ['Factura','Fecha','Proveedor','Pedido asociado','Servicio','Mes imputado','Pedido con IVA','Factura con IVA','Diferencia con IVA','Resultado'];
        if (includeNotes) header.push('Observaciones (artículos sin IVA)');
        const data = rows.map(r => [r.invoice,r.date,r.supplier,r.order,r.service,r.period,r.expected,r.actual,r.delta,r.status,...(includeNotes ? [r.notes] : [])]);
        const ws = XLSX.utils.aoa_to_sheet([header,...data]);
        ws['!cols'] = [24,14,24,35,34,15,21,21,21,23,...(includeNotes ? [85] : [])].map(wch => ({wch}));
        ws['!autofilter'] = {ref: ws['!ref']};
        rows.forEach((r,i) => ['G','H','I'].forEach(col => { const cell = ws[`${col}${i+2}`]; if (cell?.t === 'n') cell.z = '"$" #,##0.00;[Red]-"$" #,##0.00'; }));
        if (includeNotes) ws['!rows'] = [{hpt: 24},...rows.map(r => ({hpt: Math.min(409,Math.max(30,r.notes.split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/85)),0)*14))}))];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb,ws,'Control de facturas');
        XLSX.writeFile(wb,`${file}.xlsx`);
      } else {
        const doc = new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
        const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), L = 10, R = W-10;
        const widths = includeNotes ? [52,32,32,32,25,104] : [85,48,48,48,48];
        const labels = ['Pedido / factura / servicio','Pedido con IVA','Factura con IVA','Diferencia','Resultado',...(includeNotes ? ['Observaciones (artículos sin IVA)'] : [])];
        let y, page = 0;
        const font = (style,size) => {doc.setFont('helvetica',style);doc.setFontSize(size);};
        const money = n => n == null ? 'No disponible' : pdfMoney(n);
        const signed = n => n == null ? 'No calculada' : (n > 0 ? '+' : '') + pdfMoney(n);
        const startPage = () => {
          if (page) doc.addPage(); page++;
          font('bold',16); doc.setTextColor(18,43,78); doc.text('CLEAN IT | Control de facturas',L,16);
          font('normal',8);doc.setTextColor(90);doc.text(`${rows.length} facturas seleccionadas | Diferencia = factura - pedido | Pedido con IVA 21%`,L,22);
          doc.text(`Generado: ${pdfSafeText(new Date().toLocaleString('es-AR'))} | Página ${page}`,L,H-6);
          y=28;doc.setFillColor(18,43,78);doc.rect(L,y,R-L,9,'F');font('bold',8);doc.setTextColor(255);
          let x=L;labels.forEach((label,i)=>{doc.text(label,x+2,y+5.8);x+=widths[i];});y+=9;
        };
        startPage();
        rows.forEach((r,index) => {
          font('normal',8);
          const orderHeading = r.hasOrderLink ? `PEDIDO: ${r.order}` : 'SIN PEDIDO ASIGNADO';
          const values = [[`Factura: ${r.invoice}`,r.date,r.supplier,r.service,r.period].filter(Boolean).join('\n'),money(r.expected),money(r.actual),signed(r.delta),r.status,...(includeNotes ? [r.notes] : [])];
          const lines = values.map((v,i)=>doc.splitTextToSize(pdfSafeText(v),widths[i]-4));
          font('bold',8);
          const headingLines = doc.splitTextToSize(pdfSafeText(orderHeading),widths[0]-4);
          lines[0] = [...headingLines,...lines[0]];
          const count = Math.max(...lines.map(a=>a.length));
          let offset=0;
          while(offset<count) {
            if(H-14-y<14) startPage();
            const take=Math.min(count-offset,Math.floor((H-14-y-5)/3.8));
            const height=Math.max(10,take*3.8+5);
            if(index%2===0){doc.setFillColor(245,248,252);doc.rect(L,y,R-L,height,'F');}
            let x=L;
            lines.forEach((a,i)=>{
              font(i===3?'bold':'normal',8);
              doc.setTextColor(i===3 && r.delta!=null && r.delta!==0 ? 175:30,i===3 && r.delta!=null && r.delta!==0 ? 35:40,i===3 && r.delta!=null && r.delta!==0 ? 35:55);
              const part=a.slice(offset,offset+take);
              if (i===0) {
                if (offset && !part.length) {
                  font('bold',8); doc.setTextColor(r.hasOrderLink ? 18 : 175, r.hasOrderLink ? 43 : 35, r.hasOrderLink ? 78 : 35);
                  doc.text(headingLines.slice(0,take),x+2,y+4.5,{lineHeightFactor:1.3465});
                } else {
                  part.forEach((line,j)=>{
                    const heading = offset+j < headingLines.length;
                    font(heading?'bold':'normal',8);
                    doc.setTextColor(heading?(r.hasOrderLink?18:175):30,heading?(r.hasOrderLink?43:35):40,heading?(r.hasOrderLink?78:35):55);
                    doc.text(line,x+2,y+4.5+j*3.8);
                  });
                }
              } else if(part.length) doc.text(part,x+(i>=1&&i<=3?widths[i]-2:2),y+4.5,{align:i>=1&&i<=3?'right':'left',lineHeightFactor:1.3465});
              x+=widths[i];
            });
            doc.setDrawColor(220);doc.line(L,y+height,R,y+height);y+=height;offset+=take;
            if(offset<count) startPage();
          }
        });
        doc.save(`${file}.pdf`);
      }
      toast(`Exportación generada con ${rows.length} factura(s).`,'success');
    } catch(error) { console.error(error);toast(error.message || 'No se pudo exportar.','error'); }
    finally { buttonBusy(button,false); }
  }

  async function deleteSelectedInvoices() {
    if (!isFullAdmin() || !S.invoiceSelected.size) return;
    const invoices = S.invoices.filter((invoice) => S.invoiceSelected.has(invoice.id));
    if (!invoices.length) return;
    if (!confirm(`¿Eliminar ${invoices.length} factura${invoices.length === 1 ? '' : 's'} seleccionada${invoices.length === 1 ? '' : 's'}? También se eliminarán sus PDF privados.`)) return;
    buttonBusy(E.deleteSelectedInvoicesButton, true, 'Eliminando...');
    try {
      const ids = invoices.map((invoice) => invoice.id);
      const paths = invoices.map((invoice) => invoice.storage_path).filter(Boolean);
      const { error } = await S.sb.from('supplier_invoices').delete().in('id', ids);
      if (error) throw error;
      let storageError = null;
      if (paths.length) {
        const result = await S.sb.storage.from(INVOICE_BUCKET).remove(paths);
        storageError = result.error || null;
      }
      S.invoices = S.invoices.filter((invoice) => !S.invoiceSelected.has(invoice.id));
      S.invoiceSelected.clear();
      renderInvoices();
      toast(storageError ? 'Facturas eliminadas. Algunos PDF privados deberán limpiarse desde Storage.' : `${ids.length} factura${ids.length === 1 ? '' : 's'} eliminada${ids.length === 1 ? '' : 's'}.`, storageError ? 'info' : 'success');
    } catch (error) {
      console.error(error);
      toast(invoiceModuleErrorMessage(error), 'error');
    } finally {
      buttonBusy(E.deleteSelectedInvoicesButton, false);
    }
  }

  function showInvoiceModuleError(message) {
    if (!E.invoiceModuleError) return;
    E.invoiceModuleError.textContent = message;
    E.invoiceModuleError.classList.remove('d-none');
  }

  function hideInvoiceModuleError() {
    if (!E.invoiceModuleError) return;
    E.invoiceModuleError.textContent = '';
    E.invoiceModuleError.classList.add('d-none');
  }

  function invoiceModuleErrorMessage(error) {
    const message = String(error?.message || '');
    const code = String(error?.code || '');
    const lower = message.toLowerCase();
    const missingModule = code === '42P01'
      || code === 'PGRST205'
      || (lower.includes('schema cache') && (lower.includes('supplier_invoices') || lower.includes('supplier-invoices')));
    if (missingModule) {
      return 'El módulo de facturas no está disponible en Supabase. Revisá que exista la tabla supplier_invoices y el bucket supplier-invoices.';
    }
    if (code === '23514') {
      return `Supabase rechazó la factura por una restricción de datos: ${message || 'revisá la configuración de la tabla supplier_invoices.'}`;
    }
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      return `Supabase rechazó la operación por permisos: ${message || 'revisá las políticas RLS del módulo de facturas.'}`;
    }
    return message || 'No se pudo procesar la factura.';
  }

  async function processInvoiceFiles(fileList) {
    if (!isFullAdmin()) {
      toast('Solo el administrador puede cargar facturas.', 'error');
      return;
    }
    hideInvoiceModuleError();
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const invalid = files.find((file) => !String(file.name || '').toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf');
    if (invalid) {
      showInvoiceModuleError(`El archivo ${invalid.name} no es un PDF válido.`);
      return;
    }
    const oversized = files.find((file) => file.size > INVOICE_MAX_FILE_SIZE);
    if (oversized) {
      showInvoiceModuleError(`El archivo ${oversized.name} supera el máximo de 20 MB.`);
      return;
    }

    S.invoiceUploadRows = files.map((file, index) => ({
      id: `${Date.now()}-${index}`,
      name: file.name,
      status: 'queued',
      message: 'En espera'
    }));
    renderInvoiceUploadQueue();

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const row = S.invoiceUploadRows[index];
      let storagePath = null;
      try {
        row.status = 'reading';
        row.message = 'Preparando factura...';
        renderInvoiceUploadQueue();

        const buffer = await file.arrayBuffer();
        const fileHash = await sha256Hex(buffer);
        const duplicate = S.invoices.find((item) => item.file_hash && item.file_hash === fileHash);
        if (duplicate) throw new Error(`Esta factura ya fue cargada como ${duplicate.invoice_number || duplicate.file_name}.`);

        // La factura se guarda primero en Storage. El analizador del servidor lee el PDF
        // directamente desde allí, evitando límites de tamaño y problemas de OCR del navegador.
        row.message = 'Guardando PDF privado...';
        renderInvoiceUploadQueue();
        const objectId = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        storagePath = `${new Date().getFullYear()}/${objectId}-${sanitizeStorageFileName(file.name)}`;
        const { error: uploadError } = await S.sb.storage.from(INVOICE_BUCKET).upload(storagePath, file, {
          contentType: 'application/pdf',
          upsert: false,
          cacheControl: '3600'
        });
        if (uploadError) throw uploadError;

        const analyzed = await analyzeInvoicePdf(buffer.slice(0), file.name, {
          forceOcr: false,
          storagePath,
          onProgress: (message) => {
            row.status = 'reading';
            row.message = message;
            renderInvoiceUploadQueue();
          }
        });
        const extracted = analyzed.extracted;
        const parsed = analyzed.parsed;
        row.message = analyzed.method === 'ia_pdf' ? 'Comparando lectura inteligente...' : (analyzed.method === 'ocr' ? 'Comparando lectura OCR...' : 'Analizando factura...');
        renderInvoiceUploadQueue();

        const match = findBestInvoiceOrderMatch(parsed, extracted.text);
        const selectedOrder = match.order || null;
        const comparison = selectedOrder
          ? compareInvoiceAgainstOrder(parsed, selectedOrder)
          : emptyInvoiceComparison(extracted.text.trim() ? 'sin_match' : 'sin_lectura');
        applyInvoiceExtractionMeta(comparison, analyzed);
        comparison.order_reference_detected = parsed.orderReference || null;
        comparison.printed_reference_match = Boolean(match.printedReferenceMatch);
        const comparisonStatus = selectedOrder ? comparison.status : (extracted.text.trim() ? 'sin_match' : 'sin_lectura');

        const payload = {
          file_name: file.name,
          storage_path: storagePath,
          file_size: file.size,
          file_hash: fileHash,
          pdf_page_count: extracted.pageCount,
          extracted_text: extracted.text.slice(0, 250000),
          invoice_number: parsed.invoiceNumber || null,
          invoice_date: parsed.invoiceDate || null,
          supplier_name: parsed.supplierName || null,
          supplier_tax_id: parsed.supplierTaxId || null,
          currency: parsed.currency || 'ARS',
          subtotal: parsed.subtotal,
          tax_amount: parsed.taxAmount,
          total_amount: parsed.totalAmount,
          parsed_items: parsed.items,
          unmatched_lines: parsed.unmatchedLines,
          matched_order_id: selectedOrder?.id || null,
          match_score: match.score,
          match_method: selectedOrder ? 'automatico' : 'sin_match',
          match_candidates: match.candidates,
          comparison_status: comparisonStatus,
          comparison_summary: comparison,
          created_by: S.profile.id
        };

        const { data: inserted, error: insertError } = await S.sb.from('supplier_invoices').insert(payload).select('*').single();
        if (insertError) throw insertError;
        storagePath = null; // ya quedó asociado a la factura guardada
        S.invoices.unshift(inserted);
        row.status = 'done';
        row.message = selectedOrder
          ? `${selectedOrder.order_code} · ${INVOICE_STATUS_LABELS[comparisonStatus]}`
          : INVOICE_STATUS_LABELS[comparisonStatus];
      } catch (error) {
        console.error(error);
        if (storagePath) {
          try { await S.sb.storage.from(INVOICE_BUCKET).remove([storagePath]); } catch (_) { /* no-op */ }
        }
        row.status = 'error';
        row.message = invoiceModuleErrorMessage(error);
      }
      renderInvoiceUploadQueue();
    }

    E.invoicePdfInput.value = '';
    renderInvoices();
    const successful = S.invoiceUploadRows.filter((item) => item.status === 'done').length;
    if (successful) toast(`${successful} ${successful === 1 ? 'factura procesada' : 'facturas procesadas'}.`, 'success');
  }

  function renderInvoiceUploadQueue() {
    if (!E.invoiceUploadQueue) return;
    E.invoiceUploadQueue.classList.toggle('d-none', !S.invoiceUploadRows.length);
    E.invoiceUploadQueue.innerHTML = S.invoiceUploadRows.map((row) => {
      const icon = row.status === 'done' ? 'bi-check2-circle' : (row.status === 'error' ? 'bi-exclamation-triangle' : (row.status === 'reading' ? 'bi-arrow-repeat invoice-spin' : 'bi-clock'));
      return `<div class="invoice-upload-row is-${ea(row.status)}"><i class="bi ${icon}"></i><div><strong>${eh(row.name)}</strong><span>${eh(row.message)}</span></div></div>`;
    }).join('');
  }

  async function sha256Hex(buffer) {
    if (!window.crypto?.subtle) return null;
    const digest = await window.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function analyzeInvoicePdf(buffer, fileName, options = {}) {
    const { forceOcr = false, onProgress = null, storagePath = null } = options;
    let pdf = null;
    let embedded = { text: '', lines: [], pageCount: 0, confidence: null };
    let parsed = parseSupplierInvoice('', [], fileName);
    let quality = 0;
    let embeddedError = null;

    // 1) Si el PDF tiene texto real, se usa primero porque es inmediato y no consume IA.
    if (window.pdfjsLib) {
      try {
        const task = window.pdfjsLib.getDocument({ data: new Uint8Array(buffer), disableFontFace: false });
        pdf = await task.promise;
        if (onProgress) onProgress('Leyendo texto incorporado al PDF...');
        embedded = await extractEmbeddedPdfTextFromDocument(pdf);
        parsed = parseSupplierInvoice(embedded.text, embedded.lines, fileName);
        quality = invoiceParseQuality(parsed, embedded.text);
        if (!forceOcr && !invoiceExtractionNeedsOcr(embedded, parsed, quality)) {
          parsed.extractionMethod = 'texto_pdf';
          parsed.extractionConfidence = null;
          parsed.parseQuality = quality;
          return { extracted: embedded, parsed, method: 'texto_pdf', confidence: null, quality, pageCount: embedded.pageCount };
        }
      } catch (error) {
        embeddedError = error;
        console.warn('No se pudo leer la capa de texto del PDF:', error);
      }
    }

    // 2) Para PDFs escaneados o tablas difíciles se usa análisis multimodal en el servidor.
    // Esto evita depender del OCR del navegador y funciona con facturas de distintos formatos.
    if (storagePath) {
      try {
        if (onProgress) onProgress('Leyendo factura escaneada con análisis inteligente...');
        const ai = await analyzeInvoiceWithServerAi(storagePath, fileName, onProgress);
        const aiParsed = normalizeAiInvoiceParse(ai, fileName);
        const rawText = buildAiInvoiceText(aiParsed, ai);
        const aiExtracted = {
          text: rawText,
          lines: rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
          pageCount: number(ai.pageCount) || number(embedded.pageCount) || number(pdf?.numPages) || 0,
          confidence: nullableNumber(ai.confidence)
        };
        const aiQuality = invoiceParseQuality(aiParsed, aiExtracted.text);
        aiParsed.extractionMethod = 'ia_pdf';
        aiParsed.extractionConfidence = aiExtracted.confidence;
        aiParsed.parseQuality = aiQuality;
        return {
          extracted: aiExtracted,
          parsed: aiParsed,
          method: 'ia_pdf',
          confidence: aiExtracted.confidence,
          quality: aiQuality,
          pageCount: aiExtracted.pageCount
        };
      } catch (aiError) {
        console.warn('Falló el analizador inteligente de facturas:', aiError);

        // 3) Respaldo: conservar el OCR local existente si el navegador logra iniciarlo.
        if (pdf) {
          try {
            if (onProgress) onProgress('El análisis inteligente no respondió. Intentando OCR local...');
            const ocr = await extractPdfTextWithOcr(pdf, onProgress);
            const ocrParsed = parseSupplierInvoice(ocr.text, ocr.lines, fileName);
            const ocrQuality = invoiceParseQuality(ocrParsed, ocr.text);
            ocrParsed.extractionMethod = 'ocr';
            ocrParsed.extractionConfidence = ocr.confidence;
            ocrParsed.parseQuality = ocrQuality;
            return { extracted: ocr, parsed: mergeInvoiceParses(ocrParsed, parsed), method: 'ocr', confidence: ocr.confidence, quality: ocrQuality, pageCount: ocr.pageCount };
          } catch (ocrError) {
            console.warn('También falló el OCR local:', ocrError);
            const aiMessage = invoiceAiErrorMessage(aiError);
            const ocrMessage = String(ocrError?.message || 'OCR local no disponible');
            throw new Error(`${aiMessage} Respaldo OCR: ${ocrMessage}`);
          }
        }
        throw new Error(invoiceAiErrorMessage(aiError));
      } finally {
        try { if (pdf) await pdf.destroy(); } catch (_) { /* no-op */ }
      }
    }

    try { if (pdf) await pdf.destroy(); } catch (_) { /* no-op */ }
    if (embedded.text.trim()) {
      parsed.extractionMethod = 'texto_pdf';
      parsed.extractionConfidence = null;
      parsed.parseQuality = quality;
      return { extracted: embedded, parsed, method: 'texto_pdf', confidence: null, quality, pageCount: embedded.pageCount };
    }
    throw embeddedError || new Error('El PDF no contiene texto legible y no se pudo iniciar el analizador de facturas.');
  }

  async function analyzeInvoiceWithServerAi(storagePath, fileName, onProgress) {
    if (!S.session?.access_token) throw new Error('La sesión venció. Volvé a iniciar sesión.');
    if (!storagePath) throw new Error('No se encontró el PDF almacenado para analizar.');
    if (onProgress) onProgress('Analizando estructura, artículos, SKU e importes...');

    const knownMaterials = S.materials
      .filter((material) => material?.sku)
      .slice(0, 1500)
      .map((material) => ({
        sku: String(material.sku),
        name: String(material.name || ''),
        unitPrice: number(material.unit_price)
      }));

    const response = await fetch(`${String(cfg.SUPABASE_URL).replace(/\/$/, '')}/functions/v1/${INVOICE_AI_FUNCTION}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${S.session.access_token}`,
        'apikey': cfg.SUPABASE_ANON_KEY
      },
      body: JSON.stringify({
        bucket: INVOICE_BUCKET,
        storagePath,
        fileName,
        knownMaterials
      })
    });

    let payload = null;
    try { payload = await response.json(); } catch (_) { /* no-op */ }
    if (!response.ok || !payload?.ok) {
      const message = payload?.error || payload?.message || `El servidor devolvió ${response.status}.`;
      const error = new Error(message);
      error.status = response.status;
      error.code = payload?.code || null;
      throw error;
    }
    return payload.data || {};
  }

  function invoiceAiErrorMessage(error) {
    const status = number(error?.status);
    const code = String(error?.code || '');
    const message = String(error?.message || '');
    if (status === 404 || /function|not found/i.test(message)) {
      return 'El lector inteligente todavía no está publicado en Supabase. Desplegá la función analyze-invoice incluida en esta actualización.';
    }
    if (code === 'GEMINI_KEY_MISSING' || /GEMINI_API_KEY/i.test(message)) {
      return 'Falta configurar GEMINI_API_KEY en Supabase Edge Functions. Una vez cargada la clave, la app podrá leer PDFs escaneados.';
    }
    if (status === 401) return 'La sesión no está autorizada para analizar facturas. Cerrá sesión e ingresá nuevamente como administrador.';
    if (status === 403) return 'Solo el administrador puede ejecutar el análisis de facturas.';
    return `No se pudo leer la factura con el analizador inteligente: ${message || 'error desconocido'}.`;
  }

  function normalizeAiInvoiceParse(ai, fileName = '') {
    const normalizeMoney = (value) => nullableNumber(value);
    const invoiceDateRaw = String(ai.invoiceDate || '').trim();
    const invoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(invoiceDateRaw) ? invoiceDateRaw : parseInvoiceDateToIso(invoiceDateRaw);
    const items = Array.isArray(ai.items) ? ai.items.map((item) => ({
      sku: String(item?.sku || '').trim(),
      description: String(item?.description || item?.name || '').trim(),
      quantity: normalizeMoney(item?.quantity),
      unit_price: normalizeMoney(item?.unitPrice ?? item?.unit_price),
      line_total: normalizeMoney(item?.lineTotal ?? item?.line_total),
      raw_line: String(item?.rawLine || item?.raw_line || '').slice(0, 500),
      context: String(item?.context || '').slice(0, 800)
    })).filter((item) => item.sku || item.description) : [];

    return {
      invoiceNumber: String(ai.invoiceNumber || '').trim() || extractInvoiceNumber(String(ai.rawText || ''), fileName),
      invoiceDate: invoiceDate || extractInvoiceDate(String(ai.rawText || '')),
      orderReference: ai.orderReference ? {
        raw: String(ai.orderReferenceRaw || ai.orderReference || '').trim(),
        digits: invoiceOrderReferenceDigits(ai.orderReference),
        normalizedCode: invoiceOrderReferenceLabel(ai.orderReference)
      } : extractInvoiceOrderReference(String(ai.rawText || '')),
      supplierTaxId: String(ai.supplierTaxId || '').trim() || extractTaxId(String(ai.rawText || '')),
      supplierName: String(ai.supplierName || '').trim() || null,
      currency: String(ai.currency || 'ARS').toUpperCase() === 'USD' ? 'USD' : 'ARS',
      subtotal: normalizeMoney(ai.subtotal),
      taxAmount: normalizeMoney(ai.taxAmount),
      totalAmount: normalizeMoney(ai.totalAmount),
      items,
      unmatchedLines: Array.isArray(ai.unmatchedLines) ? ai.unmatchedLines.map((line) => String(line)).slice(0, 100) : [],
      detectedSkus: items.map((item) => normalizeSku(item.sku)).filter(Boolean)
    };
  }

  function buildAiInvoiceText(parsed, ai = {}) {
    const parts = [];
    const raw = String(ai.rawText || '').trim();
    if (raw) parts.push(raw);
    if (parsed.invoiceNumber) parts.push(`Factura: ${parsed.invoiceNumber}`);
    if (parsed.invoiceDate) parts.push(`Fecha: ${parsed.invoiceDate}`);
    if (parsed.orderReference) parts.push(`Pedido relacionado: ${invoiceOrderReferenceLabel(parsed.orderReference) || parsed.orderReference.raw || parsed.orderReference}`);
    if (parsed.supplierName) parts.push(`Proveedor: ${parsed.supplierName}`);
    if (parsed.supplierTaxId) parts.push(`CUIT: ${parsed.supplierTaxId}`);
    (parsed.items || []).forEach((item) => {
      parts.push([item.sku, item.quantity, item.description, item.unit_price, item.line_total].filter((value) => value !== null && value !== undefined && value !== '').join(' | '));
    });
    if (parsed.subtotal != null) parts.push(`Subtotal: ${parsed.subtotal}`);
    if (parsed.taxAmount != null) parts.push(`Impuestos: ${parsed.taxAmount}`);
    if (parsed.totalAmount != null) parts.push(`Total: ${parsed.totalAmount}`);
    return [...new Set(parts.filter(Boolean))].join('\n').trim();
  }

  async function extractEmbeddedPdfTextFromDocument(pdf) {
    const allLines = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent({ normalizeWhitespace: true });
      const pageLines = groupPdfTextItemsIntoLines(content.items || []);
      pageLines.forEach((line) => allLines.push(line));
      if (pageNumber < pdf.numPages) allLines.push('');
    }
    const text = allLines.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n').trim();
    return { text, lines: allLines.filter((line) => String(line).trim()), pageCount: pdf.numPages, confidence: null };
  }

  function invoiceExtractionNeedsOcr(extracted, parsed, quality) {
    const text = String(extracted?.text || '').trim();
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    const structuredItems = items.filter((item) => item.quantity != null && (item.unit_price != null || item.line_total != null));
    if (text.length < 120) return true;
    if (parsed?.totalAmount == null && !structuredItems.length) return true;
    if (!items.length && quality < 45) return true;
    return quality < 30;
  }

  function invoiceParseQuality(parsed, text) {
    let score = 0;
    if (parsed?.invoiceNumber) score += 12;
    if (parsed?.invoiceDate) score += 7;
    if (parsed?.supplierName) score += 5;
    if (parsed?.supplierTaxId) score += 5;
    if (parsed?.totalAmount != null) score += 25;
    if (parsed?.subtotal != null) score += 5;
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    items.forEach((item) => {
      score += 3;
      if (item.sku) score += 2;
      if (item.quantity != null) score += 2;
      if (item.unit_price != null) score += 2;
      if (item.line_total != null) score += 3;
    });
    score += Math.min(8, String(text || '').trim().length / 250);
    return Math.round(Math.min(100, score));
  }

  function mergeInvoiceParses(primary, fallback) {
    const result = { ...primary };
    ['invoiceNumber','invoiceDate','orderReference','supplierTaxId','supplierName','currency','subtotal','taxAmount','totalAmount'].forEach((key) => {
      if (result[key] == null || result[key] === '') result[key] = fallback?.[key] ?? result[key];
    });
    if ((!Array.isArray(result.items) || !result.items.length) && Array.isArray(fallback?.items)) result.items = fallback.items;
    if ((!Array.isArray(result.unmatchedLines) || !result.unmatchedLines.length) && Array.isArray(fallback?.unmatchedLines)) result.unmatchedLines = fallback.unmatchedLines;
    result.detectedSkus = (result.items || []).map((item) => normalizeSku(item.sku)).filter(Boolean);
    return result;
  }

  function withOcrTimeout(promise, timeoutMs, message) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = window.setTimeout(() => reject(new Error(message)), timeoutMs);
      })
    ]).finally(() => window.clearTimeout(timer));
  }

  function loadOcrScript(src) {
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find((script) => script.src === src);
      if (existing && window.Tesseract?.createWorker) return resolve();
      const script = existing || document.createElement('script');
      if (!existing) {
        script.src = src;
        script.async = true;
        script.crossOrigin = 'anonymous';
        document.head.appendChild(script);
      }
      const timer = window.setTimeout(() => reject(new Error(`Tiempo agotado al cargar ${src}`)), 25000);
      script.addEventListener('load', () => { window.clearTimeout(timer); resolve(); }, { once: true });
      script.addEventListener('error', () => { window.clearTimeout(timer); reject(new Error(`No se pudo cargar ${src}`)); }, { once: true });
    });
  }

  async function ensureTesseractLoaded() {
    if (window.Tesseract?.createWorker) return window.Tesseract;
    const sources = [
      'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js',
      'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
    ];
    let lastError = null;
    for (const source of sources) {
      try {
        await loadOcrScript(source);
        if (window.Tesseract?.createWorker) return window.Tesseract;
      } catch (error) {
        lastError = error;
      }
    }
    throw new Error(`No se pudo iniciar el motor OCR desde ninguno de los servidores disponibles.${lastError?.message ? ` ${lastError.message}` : ''}`);
  }

  async function getInvoiceOcrWorker() {
    const TesseractApi = await ensureTesseractLoaded();
    if (!S.invoiceOcrWorkerPromise) {
      // Se usa inglés porque reconoce correctamente letras latinas, SKU y números y
      // evita descargar dos modelos pesados. Las descripciones en español no son
      // necesarias para el cruce principal, que se realiza por SKU.
      const logger = (message) => {
        if (typeof S.invoiceOcrLogger === 'function') S.invoiceOcrLogger(message || {});
      };
      const attempts = [
        { logger },
        { logger, workerPath: 'https://unpkg.com/tesseract.js@5.1.1/dist/worker.min.js' },
        { logger, workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js' }
      ];
      S.invoiceOcrWorkerPromise = (async () => {
        let lastError = null;
        for (const options of attempts) {
          try {
            const worker = await withOcrTimeout(
              TesseractApi.createWorker('eng', 1, options),
              70000,
              'El motor OCR tardó demasiado en inicializarse.'
            );
            await worker.setParameters({
              tessedit_pageseg_mode: '6',
              preserve_interword_spaces: '1',
              user_defined_dpi: '240'
            });
            return worker;
          } catch (error) {
            lastError = error;
          }
        }
        throw lastError || new Error('No se pudo crear el motor OCR.');
      })().catch((error) => {
        S.invoiceOcrWorkerPromise = null;
        throw error;
      });
    }
    return S.invoiceOcrWorkerPromise;
  }

  async function extractPdfTextWithOcr(pdf, onProgress) {
    S.invoiceOcrTotalPages = pdf.numPages;
    S.invoiceOcrCurrentPage = 0;
    S.invoiceOcrLogger = (message) => {
      if (!onProgress) return;
      const status = String(message.status || '').toLowerCase();
      const progress = Number.isFinite(message.progress) ? Math.round(message.progress * 100) : null;
      if (status.includes('recognizing')) {
        onProgress(`OCR página ${S.invoiceOcrCurrentPage}/${S.invoiceOcrTotalPages}${progress == null ? '' : ` · ${progress}%`}`);
      } else if (status.includes('loading language') || status.includes('initializing')) {
        onProgress('Preparando reconocimiento de texto...');
      }
    };

    const worker = await getInvoiceOcrWorker();
    const pageBlocks = [];
    let confidenceSum = 0;
    let confidenceCount = 0;
    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        S.invoiceOcrCurrentPage = pageNumber;
        if (onProgress) onProgress(`Renderizando página ${pageNumber}/${pdf.numPages} para OCR...`);
        const page = await pdf.getPage(pageNumber);
        const canvas = await renderPdfPageForOcr(page);
        const result = await withOcrTimeout(
          worker.recognize(canvas),
          150000,
          `La lectura OCR de la página ${pageNumber} tardó demasiado.`
        );
        const pageText = normalizeOcrInvoiceText(result?.data?.text || '');
        const pageLines = pageText.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
        const normalizedPage = normalize(pageText);
        const remitoOnly = /documento\s+no\s+valido\s+como\s+factura/.test(normalizedPage) && /remito/.test(normalizedPage);
        pageBlocks.push({ pageNumber, text: pageText, lines: pageLines, remitoOnly });
        const pageConfidence = Number(result?.data?.confidence);
        if (Number.isFinite(pageConfidence)) {
          confidenceSum += pageConfidence;
          confidenceCount += 1;
        }
        canvas.width = 1;
        canvas.height = 1;
      }
    } finally {
      S.invoiceOcrLogger = null;
      S.invoiceOcrCurrentPage = 0;
      S.invoiceOcrTotalPages = 0;
    }
    const hasInvoicePage = pageBlocks.some((block) => !block.remitoOnly);
    const selectedBlocks = hasInvoicePage ? pageBlocks.filter((block) => !block.remitoOnly) : pageBlocks;
    const allLines = [];
    selectedBlocks.forEach((block, index) => {
      block.lines.forEach((line) => allLines.push(line));
      if (index < selectedBlocks.length - 1) allLines.push('');
    });
    const text = allLines.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n').trim();
    if (!text) throw new Error('El OCR terminó, pero no detectó texto. Probá nuevamente o verificá que el PDF no esté protegido.');
    return {
      text,
      lines: allLines.filter((line) => String(line).trim()),
      pageCount: pdf.numPages,
      confidence: confidenceCount ? Math.round(confidenceSum / confidenceCount) : null
    };
  }

  async function renderPdfPageForOcr(page) {
    const base = page.getViewport({ scale: 1 });
    const maxDimension = 3000;
    const scale = Math.max(1.6, Math.min(2.5, maxDimension / Math.max(base.width, base.height)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise;
    return canvas;
  }

  function normalizeOcrInvoiceText(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[“”]/g, '"')
      .replace(/[’`]/g, "'")
      .replace(/\s+([,.;:])/g, '$1')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n[ \t]+/g, '\n')
      .trim();
  }

  function applyInvoiceExtractionMeta(comparison, analyzed) {
    if (!comparison || !analyzed) return comparison;
    comparison.extraction_method = analyzed.method || null;
    comparison.extraction_confidence = analyzed.confidence == null ? null : number(analyzed.confidence);
    comparison.parse_quality = analyzed.quality == null ? null : number(analyzed.quality);
    comparison.ocr_used = analyzed.method === 'ocr';
    return comparison;
  }

  function groupPdfTextItemsIntoLines(items) {
    const rows = [];
    items.forEach((item) => {
      const text = String(item.str || '').trim();
      if (!text) return;
      const x = number(item.transform?.[4]);
      const y = number(item.transform?.[5]);
      let row = rows.find((candidate) => Math.abs(candidate.y - y) <= 2.5);
      if (!row) {
        row = { y, parts: [] };
        rows.push(row);
      }
      row.parts.push({ x, text });
    });
    return rows
      .sort((a, b) => b.y - a.y)
      .map((row) => row.parts.sort((a, b) => a.x - b.x).map((part) => part.text).join(' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  function parseSupplierInvoice(text, lines, fileName = '') {
    const cleanText = String(text || '').replace(/\u00a0/g, ' ');
    const invoiceNumber = extractInvoiceNumber(cleanText, fileName);
    const invoiceDate = extractInvoiceDate(cleanText);
    const orderReference = extractInvoiceOrderReference(cleanText);
    const supplierTaxId = extractTaxId(cleanText);
    const supplierName = extractSupplierName(lines, supplierTaxId);
    const totals = extractInvoiceTotals(cleanText, lines);
    const itemResult = extractInvoiceItems(lines, cleanText);
    return {
      invoiceNumber,
      invoiceDate,
      orderReference,
      supplierTaxId,
      supplierName,
      currency: /\bUSD\b|U\$S|D[ÓO]LAR/i.test(cleanText) ? 'USD' : 'ARS',
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      totalAmount: totals.total,
      items: itemResult.items,
      unmatchedLines: itemResult.unmatchedLines,
      detectedSkus: itemResult.items.map((item) => normalizeSku(item.sku)).filter(Boolean)
    };
  }

  function extractInvoiceNumber(text, fileName = '') {
    const patterns = [
      /(?:factura|comprobante)\s*(?:electr[oó]nica)?\s*(?:n[º°o.]|nro\.?|n[uú]mero|#)?\s*[:\-]?\s*([A-Z]?\s*\d{1,5}\s*[-–]\s*\d{4,12})/i,
      /(?:factura\s*)?(?:n[º°o.]|nro\.?)\s*([0-9][0-9\s]{2,7})\s*[-–]\s*(\d{6,12})/i,
      /\b([ABCEMT])\s+(\d{4,5}\s*[-–]\s*\d{6,12})\b/i
    ];
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (!match) continue;
      if (match.length >= 3 && /^\d[\d\s]+$/.test(String(match[1] || '').trim())) {
        const point = String(match[1]).replace(/\D/g, '').padStart(4, '0').slice(-5);
        const numberPart = String(match[2]).replace(/\D/g, '').padStart(8, '0');
        return `${point}-${numberPart}`;
      }
      const raw = match[2] ? `${match[1]} ${match[2]}` : match[1];
      return String(raw).replace(/\s+/g, '').replace('–', '-');
    }

    const fileMatch = String(fileName || '').match(/(?:FAC(?:TURA)?[^0-9]*)?(\d{3,5})\s*[-_]\s*(\d{6,12})/i);
    if (fileMatch) return `${fileMatch[1].padStart(4, '0')}-${fileMatch[2].padStart(8, '0')}`;
    return null;
  }

  function extractInvoiceOrderReference(text) {
    const source = String(text || '').replace(/\u00a0/g, ' ');
    const patterns = [
      /\bpedido\s*(?:n(?:ro|umero)?\.?|n[°ºo.]?|#)?\s*[:\-]?\s*(?:ped\s*[-–]?\s*)?0*(\d{2,8})\b/i,
      /\b(?:n(?:ro|umero)?\.?\s+de\s+pedido|pedido\s+cliente|pedido\s+interno)\s*[:\-]?\s*(?:ped\s*[-–]?\s*)?0*(\d{2,8})\b/i,
      /\bPED\s*[-–]\s*0*(\d{2,8})\b/i
    ];
    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (!match) continue;
      const digits = String(match[1] || '').replace(/\D/g, '').replace(/^0+/, '') || '0';
      return {
        raw: match[0].replace(/\s+/g, ' ').trim(),
        digits,
        normalizedCode: `PED-${digits.padStart(6, '0')}`
      };
    }
    return null;
  }

  function invoiceOrderReferenceDigits(value) {
    if (!value) return '';
    if (typeof value === 'object') {
      const rawDigits = String(value.digits || value.normalizedCode || value.raw || '').replace(/\D/g, '');
      return rawDigits.replace(/^0+/, '') || (rawDigits ? '0' : '');
    }
    const rawDigits = String(value).replace(/\D/g, '');
    return rawDigits.replace(/^0+/, '') || (rawDigits ? '0' : '');
  }

  function invoiceOrderReferenceLabel(value) {
    const digits = invoiceOrderReferenceDigits(value);
    return digits ? `PED-${digits.padStart(6, '0')}` : '';
  }

  function invoiceOrderReferenceMatchesOrder(reference, order) {
    const refDigits = invoiceOrderReferenceDigits(reference);
    if (!refDigits || !order) return false;
    const orderDigitsRaw = String(order.order_code || '').replace(/\D/g, '');
    const orderDigits = orderDigitsRaw.replace(/^0+/, '') || (orderDigitsRaw ? '0' : '');
    return orderDigits === refDigits;
  }

  function extractInvoiceDate(text) {
    const patterns = [
      /(?:fecha\s+de\s+emisi[oó]n|fecha\s+emisi[oó]n|fecha)\s*[:\-]?\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i,
      /(?:fecha\s+de\s+emisi[oó]n|fecha\s+emisi[oó]n|fecha)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})/i,
      /\b(\d{1,2}[\/]\d{1,2}[\/]\d{4})\b/
    ];
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (!match) continue;
      const iso = parseInvoiceDateToIso(match[1]);
      if (iso) return iso;
    }
    return null;
  }

  function parseInvoiceDateToIso(value) {
    const parts = String(value || '').trim().split(/[\/\-.]/).map(Number);
    if (parts.length !== 3) return null;
    let [day, month, year] = parts;
    if (parts[0] > 1900) [year, month, day] = parts;
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function extractTaxId(text) {
    const match = text.match(/(?:CUIT|C\.U\.I\.T\.?|CUIL)\s*(?:N[°ºO]\.?\s*)?[:\-]?\s*(\d{2})\s*[- ]?\s*(\d{8})\s*[- ]?\s*(\d)/i);
    return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
  }

  function extractSupplierName(lines, taxId) {
    const candidates = (lines || []).slice(0, 24).map((line) => String(line || '').trim()).filter(Boolean);
    const blocked = /factura|original|duplicado|triplicado|cuit|ingresos brutos|inicio de actividades|fecha|cliente|señor|domicilio|iva|responsable|condici[oó]n de venta|punto de venta/i;
    const taxDigits = String(taxId || '').replace(/\D/g, '');
    const best = candidates
      .filter((line) => line.length >= 4 && line.length <= 100)
      .filter((line) => !blocked.test(line))
      .filter((line) => !taxDigits || !line.replace(/\D/g, '').includes(taxDigits))
      .map((line, index) => ({ line, score: supplierNameScore(line, index) }))
      .sort((a, b) => b.score - a.score)[0];
    return best?.score > 0 ? cleanSupplierName(best.line) : null;
  }

  function cleanSupplierName(value) {
    let text = String(value || '').replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+/, '').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9.)]+$/, '').trim();
    text = text.replace(/\s+/g, ' ');
    return text || null;
  }

  function supplierNameScore(line, index) {
    let score = Math.max(0, 25 - index);
    if (/[A-ZÁÉÍÓÚÑ]{3,}/.test(line)) score += 12;
    if (/\b(SA|S\s*[.,]?\s*A\s*[.,]?|SRL|S\s*[.,]?\s*R\s*[.,]?\s*L\s*[.,]?|SAS|SOCIEDAD|COOPERATIVA)\b/i.test(line)) score += 25;
    if (/\d{4,}/.test(line)) score -= 15;
    if (/\$|%/.test(line)) score -= 20;
    return score;
  }

  function extractInvoiceTotals(text, lines) {
    const candidates = [];
    (lines || []).forEach((line, index) => {
      const normalizedLine = normalize(line);
      const numbers = extractLocalizedNumbers(line).filter((item) => item.value >= 0);
      if (!numbers.length) return;
      const value = numbers[numbers.length - 1].value;
      let kind = null;
      let score = index / Math.max(1, lines.length) * 10;
      if (/\btotal\s+(?:a\s+pagar|final|factura|comprobante)\b/.test(normalizedLine)) { kind = 'total'; score += 100; }
      else if (/\bimporte\s+total\b/.test(normalizedLine)) { kind = 'total'; score += 95; }
      else if (/^\s*total\b/.test(normalizedLine) && !/subtotal/.test(normalizedLine)) { kind = 'total'; score += 85; }
      else if (/\bsubtotal\b/.test(normalizedLine)) { kind = 'subtotal'; score += 70; }
      else if ((/\biva\b|impuesto/.test(normalizedLine)) && !/responsable|cuit|cuil/.test(normalizedLine) && (/%|importe|monto|\biva\s+\d/.test(normalizedLine))) { kind = 'tax'; score += 55; }
      if (kind) candidates.push({ kind, value, score, line });
    });

    const totalCandidate = candidates.filter((item) => item.kind === 'total').sort((a, b) => b.score - a.score || b.value - a.value)[0];
    const subtotalCandidate = candidates.filter((item) => item.kind === 'subtotal').sort((a, b) => b.score - a.score)[0];
    const taxValues = candidates
      .filter((item) => item.kind === 'tax' && item.value > 0)
      .map((item) => roundMoney(item.value));
    const uniqueTaxValues = [...new Set(taxValues.map((value) => value.toFixed(2)))].map(Number);
    const taxAmount = uniqueTaxValues.length ? roundMoney(uniqueTaxValues.reduce((sum, value) => sum + value, 0)) : null;

    const total = totalCandidate?.value ?? null;
    return {
      subtotal: subtotalCandidate?.value ?? null,
      taxAmount,
      total
    };
  }

  function extractInvoiceItems(lines, fullText) {
    const known = new Map();
    S.materials.forEach((material) => {
      const sku = normalizeSku(material.sku);
      if (sku) known.set(sku, { sku: material.sku, name: material.name, unitPrice: number(material.unit_price) });
    });
    S.orderItems.forEach((item) => {
      const sku = normalizeSku(item.item_sku);
      if (sku && !known.has(sku)) known.set(sku, { sku: item.item_sku, name: item.item_name, unitPrice: number(item.unit_price) });
    });

    const found = [];
    const usedLineIndexes = new Set();
    (lines || []).forEach((line, index) => {
      const compactLine = normalizeSku(line);
      if (!compactLine) return;
      const matchedSku = matchKnownSkuInInvoiceLine(line, compactLine, known);
      if (!matchedSku) return;
      const { normalizedSku, meta, detectedToken, fuzzy, similarity } = matchedSku;
      const contextLines = [lines[index - 1], line, lines[index + 1]].filter(Boolean);
      const context = contextLines.join(' ');
      const values = extractLocalizedNumbers(line, detectedToken || normalizedSku);
      const inferred = inferInvoiceLineValues(values, meta.unitPrice);
      found.push({
        sku: meta.sku,
        description: meta.name || extractInvoiceItemDescription(line, detectedToken || meta.sku, meta.name),
        quantity: inferred.quantity,
        unit_price: inferred.unitPrice,
        line_total: inferred.lineTotal,
        raw_line: String(line).slice(0, 500),
        context: context.slice(0, 800),
        ocr_sku_detected: fuzzy ? detectedToken : null,
        ocr_sku_similarity: fuzzy ? roundMoney(similarity * 100) : 100
      });
      usedLineIndexes.add(index);
    });

    // También detecta líneas con un SKU nuevo o desconocido para señalar artículos extra.
    (lines || []).forEach((line, index) => {
      if (usedLineIndexes.has(index)) return;
      const generic = extractGenericInvoiceItemLine(line, known);
      if (!generic) return;
      found.push(generic);
      usedLineIndexes.add(index);
    });

    const deduped = [];
    const bySku = new Map();
    found.forEach((item) => {
      const key = normalizeSku(item.sku);
      if (!bySku.has(key)) {
        bySku.set(key, item);
        deduped.push(item);
      } else {
        const existing = bySku.get(key);
        if ((item.quantity != null ? 1 : 0) + (item.line_total != null ? 1 : 0) > (existing.quantity != null ? 1 : 0) + (existing.line_total != null ? 1 : 0)) {
          Object.assign(existing, item);
        }
      }
    });

    // Cuando el PDF parte un SKU con espacios o guiones, buscarlo también sobre todo el texto compactado.
    const compactText = normalizeSku(fullText);
    known.forEach((meta, sku) => {
      if (deduped.some((item) => normalizeSku(item.sku) === sku)) return;
      if (sku.length >= 6 && compactText.includes(sku)) {
        deduped.push({ sku: meta.sku, description: meta.name, quantity: null, unit_price: null, line_total: null, raw_line: 'SKU detectado en el PDF sin línea estructurada' });
      }
    });

    const unmatchedLines = (lines || [])
      .map((line, index) => ({ line, index }))
      .filter((item) => !usedLineIndexes.has(item.index))
      .filter((item) => /\$|\d+[.,]\d{2}/.test(item.line) && item.line.length < 500)
      .slice(0, 100)
      .map((item) => item.line);
    return { items: deduped, unmatchedLines };
  }

  function matchKnownSkuInInvoiceLine(line, compactLine, known) {
    const exact = [...known.entries()]
      .filter(([sku]) => sku.length >= 4 && compactLine.includes(sku))
      .sort((a, b) => b[0].length - a[0].length)[0];
    if (exact) return { normalizedSku: exact[0], meta: exact[1], detectedToken: exact[0], fuzzy: false, similarity: 1 };

    const rawTokens = String(line || '').trim().split(/\s+/).slice(0, 3);
    const candidates = rawTokens
      .map((token) => normalizeSku(token))
      .filter((token) => token.length >= 6 && token.length <= 36 && /[A-Z]/.test(token) && /\d/.test(token));
    if (!candidates.length) return null;

    let best = null;
    let second = null;
    for (const candidate of candidates) {
      for (const [sku, meta] of known.entries()) {
        if (sku.length < 6 || Math.abs(sku.length - candidate.length) > 2) continue;
        const distance = levenshteinDistance(candidate, sku, 3);
        const maxDistance = Math.max(candidate.length, sku.length) >= 13 ? 2 : 1;
        if (distance > maxDistance) continue;
        const similarity = 1 - distance / Math.max(candidate.length, sku.length);
        const result = { normalizedSku: sku, meta, detectedToken: candidate, fuzzy: true, similarity, distance };
        if (!best || similarity > best.similarity) {
          second = best;
          best = result;
        } else if (!second || similarity > second.similarity) {
          second = result;
        }
      }
    }
    if (!best || best.similarity < 0.88) return null;
    if (second && second.normalizedSku !== best.normalizedSku && Math.abs(best.similarity - second.similarity) < 0.025) return null;
    return best;
  }

  function levenshteinDistance(a, b, stopAfter = Infinity) {
    const left = String(a || '');
    const right = String(b || '');
    if (left === right) return 0;
    if (!left.length) return right.length;
    if (!right.length) return left.length;
    if (Math.abs(left.length - right.length) > stopAfter) return stopAfter + 1;
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let i = 1; i <= left.length; i += 1) {
      const current = [i];
      let rowMin = current[0];
      for (let j = 1; j <= right.length; j += 1) {
        const cost = left[i - 1] === right[j - 1] ? 0 : 1;
        const value = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
        current[j] = value;
        rowMin = Math.min(rowMin, value);
      }
      if (rowMin > stopAfter) return stopAfter + 1;
      previous = current;
    }
    return previous[right.length];
  }

  function extractGenericInvoiceItemLine(line, known = new Map()) {
    const text = String(line || '').trim();
    if (text.length < 8 || text.length > 500) return null;
    if (/\b(total|subtotal|iva|impuesto|factura|cuit|cuil|fecha|vencimiento|cae|remito|pedido|orden|importe|neto|exento|percepcion|percepción)\b/i.test(text)) return null;
    const tokens = text.split(/\s+/).slice(0, 7);
    const skuToken = tokens.find((token, index) => {
      if (index > 1) return false;
      const cleaned = token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9._\/-]+$/g, '');
      const compact = normalizeSku(cleaned);
      const alphaNumericSku = compact.length >= 4 && compact.length <= 30 && /[A-Z]/.test(compact) && /\d/.test(compact);
      const numericSku = /^\d{6,18}$/.test(compact) && /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(text.replace(cleaned, ''));
      return alphaNumericSku || numericSku;
    });
    if (!skuToken) return null;
    const sku = skuToken.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9._\/-]+$/g, '');
    const compactSku = normalizeSku(sku);
    const closeKnownSku = [...known.keys()].some((knownSku) => {
      if (Math.abs(knownSku.length - compactSku.length) > 2) return false;
      const distance = levenshteinDistance(compactSku, knownSku, 3);
      return distance <= (Math.max(compactSku.length, knownSku.length) >= 13 ? 2 : 1);
    });
    if (closeKnownSku) return null;
    const values = extractLocalizedNumbers(text, compactSku);
    if (values.length < 2) return null;
    const inferred = inferInvoiceLineValues(values, 0);
    if (inferred.lineTotal == null) return null;
    const description = extractInvoiceItemDescription(text, sku, sku);
    return {
      sku,
      description: description || sku,
      quantity: inferred.quantity,
      unit_price: inferred.unitPrice,
      line_total: inferred.lineTotal,
      raw_line: text.slice(0, 500),
      context: text.slice(0, 800),
      unknown_sku: true
    };
  }

  function extractInvoiceItemDescription(line, sku, fallback) {
    let value = String(line || '');
    const skuPattern = String(sku || '').split('').map((char) => /[a-z0-9]/i.test(char) ? `${char}[\\s\\-_.]*` : '').join('');
    if (skuPattern) value = value.replace(new RegExp(skuPattern, 'i'), ' ');
    value = value.replace(/(?:\$\s*)?[-+]?\d[\d.,]*/g, ' ').replace(/\s+/g, ' ').trim();
    return value.length >= 3 ? value.slice(0, 180) : fallback;
  }

  function inferInvoiceLineValues(values, catalogPrice) {
    const nums = values.map((item) => item.value).filter((value) => value >= 0 && Number.isFinite(value));
    if (nums.length >= 3) {
      const quantity = nums[0];
      const unitPrice = nums[nums.length - 2];
      const lineTotal = nums[nums.length - 1];
      const relationError = Math.abs(quantity * unitPrice - lineTotal) / Math.max(1, lineTotal);
      if (quantity > 0 && quantity <= 9999 && unitPrice >= 0 && lineTotal >= 0 && relationError <= 0.035) {
        return { quantity, unitPrice, lineTotal };
      }
    }
    let best = null;
    for (let i = 0; i < nums.length; i += 1) {
      for (let j = i + 1; j < nums.length; j += 1) {
        for (let k = j + 1; k < nums.length; k += 1) {
          const quantity = nums[i];
          const unitPrice = nums[j];
          const lineTotal = nums[k];
          if (quantity <= 0 || quantity > 9999 || unitPrice < 0 || lineTotal < 0) continue;
          const relationError = Math.abs(quantity * unitPrice - lineTotal) / Math.max(1, lineTotal);
          let score = relationError * 100;
          if (catalogPrice > 0) score += Math.abs(unitPrice - catalogPrice) / catalogPrice * 12;
          if (!best || score < best.score) best = { quantity, unitPrice, lineTotal, score };
        }
      }
    }
    if (best && best.score <= 15) return { quantity: best.quantity, unitPrice: best.unitPrice, lineTotal: best.lineTotal };

    if (nums.length >= 2) {
      const lineTotal = nums[nums.length - 1];
      const quantityCandidates = nums.slice(0, -1).filter((value) => value > 0 && value <= 9999);
      let quantity = quantityCandidates[0] ?? null;
      if (catalogPrice > 0 && lineTotal > 0) {
        const inferredQty = lineTotal / catalogPrice;
        const nearest = quantityCandidates.sort((a, b) => Math.abs(a - inferredQty) - Math.abs(b - inferredQty))[0];
        if (nearest != null) quantity = nearest;
      }
      const unitPrice = quantity ? roundMoney(lineTotal / quantity) : (nums.length >= 3 ? nums[nums.length - 2] : null);
      return { quantity, unitPrice, lineTotal };
    }
    return { quantity: null, unitPrice: null, lineTotal: nums.length ? nums[0] : null };
  }

  function extractLocalizedNumbers(text, skuToIgnore = '') {
    let value = String(text || '');
    const compactSku = normalizeSku(skuToIgnore);
    if (compactSku) {
      const chars = compactSku.split('').map((char) => `${escapeRegExp(char)}[\\s\\-_.!|/\\\\]*`).join('');
      value = value.replace(new RegExp(chars, 'ig'), ' ');
    }
    const matches = value.match(/(?:\$|AR\$|U\$S)?\s*-?(?:\d{1,3}(?:\.\d{3})+,\d{1,4}|\d+,\d{1,4}|\d{1,3}(?:\.\d{3})+|\d+\.\d{1,4}|\d+)/gi) || [];
    return matches.map((raw) => ({ raw, value: parseLocalizedNumber(raw) })).filter((item) => Number.isFinite(item.value));
  }

  function parseLocalizedNumber(raw) {
    let value = String(raw || '').replace(/[^0-9,.-]/g, '').trim();
    if (!value) return NaN;
    const lastComma = value.lastIndexOf(',');
    const lastDot = value.lastIndexOf('.');
    if (lastComma >= 0 && lastDot >= 0) {
      if (lastComma > lastDot) value = value.replace(/\./g, '').replace(',', '.');
      else value = value.replace(/,/g, '');
    } else if (lastComma >= 0) {
      const decimals = value.length - lastComma - 1;
      value = decimals >= 1 && decimals <= 4 ? value.replace(/\./g, '').replace(',', '.') : value.replace(/,/g, '');
    } else if (lastDot >= 0) {
      const decimals = value.length - lastDot - 1;
      const dotCount = (value.match(/\./g) || []).length;
      if (dotCount > 1 || decimals === 3) value = value.replace(/\./g, '');
    }
    return Number(value);
  }

  function normalizeSku(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function escapeRegExp(value) {
    return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function sanitizeStorageFileName(value) {
    const cleaned = String(value || 'factura.pdf').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-');
    return cleaned.slice(-140) || 'factura.pdf';
  }

  function findBestInvoiceOrderMatch(parsed, rawText) {
    const candidates = S.orders
      .filter((order) => order.status !== 'cancelado')
      .map((order) => scoreInvoiceOrderCandidate(parsed, rawText, order))
      .sort((a, b) => b.score - a.score || new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);
    const best = candidates[0];
    const second = candidates[1];
    const hasPrintedReference = Boolean(best?.reasons?.some((reason) => /pedido impreso|número de pedido exacto|referencia numérica del pedido/i.test(reason)));
    const hasClearLead = !second || best.score - second.score >= 8;
    const reliable = best && best.score >= INVOICE_MATCH_THRESHOLD && (hasPrintedReference || hasClearLead);
    const printedReferenceMatch = Boolean(reliable && best?.reasons?.some((reason) => /pedido impreso en factura/i.test(reason)));
    return {
      order: reliable ? S.orders.find((item) => item.id === best.order_id) || null : null,
      score: reliable ? best.score : (best?.score || 0),
      printedReferenceMatch,
      printedReference: parsed?.orderReference || extractInvoiceOrderReference(rawText),
      candidates
    };
  }

  function scoreInvoiceOrderCandidate(parsed, rawText, order) {
    const service = serviceById(order.service_id);
    const orderItems = itemsForOrder(order.id);
    const rawNormalized = normalize(rawText);
    const rawCompact = normalizeSku(rawText);
    const orderCodeCompact = normalizeSku(order.order_code);
    const orderDigits = String(order.order_code || '').replace(/\D/g, '').replace(/^0+/, '');
    let score = 0;
    const reasons = [];

    const printedOrderRef = parsed?.orderReference || extractInvoiceOrderReference(rawText);
    if (invoiceOrderReferenceMatchesOrder(printedOrderRef, order)) {
      score += 100;
      reasons.push(`Pedido impreso en factura: ${invoiceOrderReferenceLabel(printedOrderRef)}`);
    }

    if (!invoiceOrderReferenceMatchesOrder(printedOrderRef, order) && orderCodeCompact && rawCompact.includes(orderCodeCompact)) {
      score += 80;
      reasons.push('Número de pedido exacto');
    } else if (orderDigits.length >= 3 && new RegExp(`(?:pedido|orden|oc|referencia)[^\\d]{0,15}0*${escapeRegExp(orderDigits)}\\b`, 'i').test(rawText)) {
      score += 45;
      reasons.push('Referencia numérica del pedido');
    }

    const invoiceSkus = new Set((parsed.items || []).map((item) => normalizeSku(item.sku)).filter(Boolean));
    const orderSkus = new Set(orderItems.map((item) => normalizeSku(item.item_sku)).filter(Boolean));
    const skuMatches = [...orderSkus].filter((sku) => invoiceSkus.has(sku)).length;
    const skuCoverage = orderSkus.size ? skuMatches / orderSkus.size : 0;
    if (skuMatches) {
      score += Math.min(55, 20 + skuCoverage * 35);
      reasons.push(`${skuMatches} SKU coincidente${skuMatches === 1 ? '' : 's'}`);
    }

    const candidateOrderTotal = invoiceComparisonOrderTotal(order, orderItems);
    if ((parsed.totalAmount != null || parsed.subtotal != null) && candidateOrderTotal > 0) {
      const comparable = selectInvoiceComparableAmount(parsed, candidateOrderTotal);
      const diffPercent = comparable.value == null ? 100 : Math.abs(number(comparable.value) - candidateOrderTotal) / Math.max(1, candidateOrderTotal) * 100;
      const basisLabel = comparable.basis === 'subtotal' ? 'subtotal' : 'subtotal estimado';
      if (diffPercent <= 0.5) { score += 30; reasons.push(`Importe ${basisLabel} prácticamente exacto`); }
      else if (diffPercent <= 3) { score += 20; reasons.push(`Importe ${basisLabel} cercano`); }
      else if (diffPercent <= 10) { score += 8; reasons.push(`Importe ${basisLabel} aproximado`); }
      else score -= Math.min(20, diffPercent / 3);
    }

    if (parsed.invoiceDate && order.created_at) {
      const invoiceDate = new Date(`${parsed.invoiceDate}T12:00:00`);
      const days = Math.abs(invoiceDate - new Date(order.created_at)) / 86400000;
      if (days <= 7) { score += 10; reasons.push('Fecha cercana'); }
      else if (days <= 30) score += 5;
      else if (days > 180) score -= 10;
    }

    const serviceName = normalize(service?.name || '');
    const serviceAddress = normalize(service?.address || '');
    if (serviceName.length >= 4 && rawNormalized.includes(serviceName)) { score += 12; reasons.push('Servicio mencionado'); }
    if (serviceAddress.length >= 6 && rawNormalized.includes(serviceAddress)) { score += 6; reasons.push('Dirección coincidente'); }

    score = Math.max(0, Math.min(100, roundMoney(score)));
    return {
      order_id: order.id,
      order_code: order.order_code,
      service_name: service?.name || 'Servicio eliminado',
      total_amount: candidateOrderTotal,
      created_at: order.created_at,
      score,
      reasons
    };
  }

  function selectInvoiceComparableAmount(source, orderTotal) {
    const total = source?.totalAmount != null ? nullableNumber(source.totalAmount) : nullableNumber(source?.total_amount);
    const subtotal = nullableNumber(source?.subtotal);
    if (subtotal != null) return { basis: 'subtotal', value: subtotal };
    if (total == null) return { basis: null, value: null };
    return { basis: 'subtotal_estimated', value: roundMoney(total / 1.21) };
  }

  function emptyInvoiceComparison(status = 'pendiente') {
    return {
      status,
      total_ok: false,
      order_total: null,
      invoice_total: null,
      invoice_document_total: null,
      invoice_subtotal: null,
      invoice_comparison_basis: null,
      total_difference: null,
      matched_count: 0,
      ok_count: 0,
      difference_count: 0,
      missing_count: 0,
      extra_count: 0,
      unreadable_count: 0,
      rows: [],
      generated_at: new Date().toISOString()
    };
  }

  function invoicePriceReference(order) {
    const value = order?.invoice_price_reference;
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  }

  function invoicePriceReferenceItem(order, orderItem) {
    const reference = invoicePriceReference(order);
    if (!reference?.items || typeof reference.items !== 'object') return null;
    return reference.items[orderItem.id] || null;
  }

  function comparisonPriceForOrderItem(order, orderItem) {
    const referenceItem = invoicePriceReferenceItem(order, orderItem);
    const originalUnit = number(orderItem.unit_price);
    const originalLine = number(orderItem.line_total);
    if (!referenceItem || referenceItem.final_unit_price == null) {
      const originalListUnit = orderItem?.list_unit_price == null ? originalUnit : number(orderItem.list_unit_price);
      return { unit: originalUnit, line: originalLine, listUnit: originalListUnit, originalUnit, originalLine, originalListUnit, overridden: false };
    }
    const unit = roundMoney(referenceItem.final_unit_price);
    const listUnit = referenceItem.list_unit_price == null ? unit : roundMoney(referenceItem.list_unit_price);
    const originalListUnit = orderItem?.list_unit_price == null ? originalUnit : number(orderItem.list_unit_price);
    const line = roundMoney(number(orderItem.quantity) * unit);
    return { unit, line, listUnit, originalUnit, originalLine, originalListUnit, overridden: Math.abs(unit - originalUnit) > 0.009 };
  }

  function invoiceComparisonOrderTotal(order, orderItems = itemsForOrder(order.id)) {
    if (!invoicePriceReference(order)) return number(order.total_amount);
    return roundMoney(number(order.total_amount) + orderItems.reduce((sum, item) => { const price = comparisonPriceForOrderItem(order, item); return sum + (price.overridden ? price.line - price.originalLine : 0); }, 0));
  }

  function compareInvoiceAgainstOrder(parsedOrInvoice, order) {
    const invoiceItems = Array.isArray(parsedOrInvoice?.items)
      ? parsedOrInvoice.items
      : (Array.isArray(parsedOrInvoice?.parsed_items) ? parsedOrInvoice.parsed_items : []);
    const orderItems = itemsForOrder(order.id);
    const comparisonOrderTotal = invoiceComparisonOrderTotal(order, orderItems);
    const comparableAmount = selectInvoiceComparableAmount(parsedOrInvoice, comparisonOrderTotal);
    const invoiceTotal = comparableAmount.value;
    const invoiceFiscalTotal = parsedOrInvoice?.totalAmount != null ? parsedOrInvoice.totalAmount : parsedOrInvoice?.total_amount;
    const invoiceSubtotal = parsedOrInvoice?.subtotal != null ? parsedOrInvoice.subtotal : null;
    const used = new Set();
    const hasStructuredItems = invoiceItems.length > 0;
    const rows = orderItems.map((orderItem) => {
      if (!hasStructuredItems) return unreadableInvoiceLine(order, orderItem);
      const invoiceIndex = findInvoiceItemForOrderItem(orderItem, invoiceItems, used);
      const invoiceItem = invoiceIndex >= 0 ? invoiceItems[invoiceIndex] : null;
      if (invoiceIndex >= 0) used.add(invoiceIndex);
      return compareInvoiceLine(order, orderItem, invoiceItem);
    });

    invoiceItems.forEach((item, index) => {
      if (used.has(index)) return;
      rows.push({
        key: `extra-${index}`,
        result: 'extra',
        order_item_id: null,
        item_name: item.description || item.sku || 'Artículo no identificado',
        sku: item.sku || '',
        order_quantity: null,
        invoice_quantity: nullableNumber(item.quantity),
        order_unit_price: null,
        invoice_unit_price: nullableNumber(item.unit_price),
        order_line_total: null,
        invoice_line_total: nullableNumber(item.line_total),
        issues: ['Artículo facturado que no figura en el pedido']
      });
    });

    const totalTolerance = moneyTolerance(comparisonOrderTotal);
    const totalDifference = invoiceTotal == null ? null : roundMoney(number(invoiceTotal) - comparisonOrderTotal);
    const grossDifference = invoiceFiscalTotal == null ? null : roundMoney(number(invoiceFiscalTotal) - totalWithVat(comparisonOrderTotal));
    const totalOk = totalDifference != null && Math.abs(totalDifference) <= totalTolerance && (grossDifference == null || Math.abs(grossDifference) <= moneyTolerance(totalWithVat(comparisonOrderTotal)));
    const missingCount = rows.filter((row) => row.result === 'missing').length;
    const extraCount = rows.filter((row) => row.result === 'extra').length;
    const differenceCount = rows.filter((row) => row.result === 'difference').length;
    const unreadableCount = rows.filter((row) => row.result === 'partial').length;
    const okCount = rows.filter((row) => row.result === 'ok').length;
    let status = 'coincide';
    if (missingCount || extraCount || differenceCount || (invoiceTotal != null && !totalOk)) status = 'diferencias';
    else if (!hasStructuredItems || unreadableCount || invoiceTotal == null) status = 'parcial';

    const extractionMeta = invoiceExtractionMetaFrom(parsedOrInvoice);
    return {
      ...extractionMeta,
      status,
      total_ok: totalOk,
      order_total: comparisonOrderTotal,
      order_total_original: number(order.total_amount),
      invoice_price_reference_active: Boolean(invoicePriceReference(order)),
      invoice_price_reference_source: invoicePriceReference(order)?.source_file || null,
      invoice_price_reference_applied_count: number(invoicePriceReference(order)?.applied_count),
      invoice_price_reference_missing_count: number(invoicePriceReference(order)?.missing_count),
      invoice_total: invoiceTotal == null ? null : number(invoiceTotal),
      invoice_document_total: invoiceFiscalTotal == null ? null : number(invoiceFiscalTotal),
      invoice_subtotal: invoiceSubtotal == null ? null : number(invoiceSubtotal),
      invoice_comparison_basis: comparableAmount.basis,
      total_difference: totalDifference,
      gross_difference: grossDifference,
      matched_count: rows.filter((row) => !['missing', 'extra'].includes(row.result)).length,
      ok_count: okCount,
      difference_count: differenceCount,
      missing_count: missingCount,
      extra_count: extraCount,
      unreadable_count: unreadableCount,
      rows,
      generated_at: new Date().toISOString()
    };
  }

  function invoiceExtractionMetaFrom(source) {
    const summary = source?.comparison_summary && typeof source.comparison_summary === 'object' ? source.comparison_summary : {};
    const method = source?.extractionMethod || summary.extraction_method || null;
    const confidence = source?.extractionConfidence ?? summary.extraction_confidence ?? null;
    const quality = source?.parseQuality ?? summary.parse_quality ?? null;
    return {
      extraction_method: method,
      extraction_confidence: confidence == null ? null : number(confidence),
      parse_quality: quality == null ? null : number(quality),
      ocr_used: method === 'ocr' || Boolean(summary.ocr_used),
      reading_corrected_manually: Boolean(summary.reading_corrected_manually)
    };
  }

  function findInvoiceItemForOrderItem(orderItem, invoiceItems, used) {
    const sku = normalizeSku(orderItem.item_sku);
    if (sku) {
      const exact = invoiceItems.findIndex((item, index) => !used.has(index) && normalizeSku(item.sku) === sku);
      if (exact >= 0) return exact;
    }
    const orderName = normalize(orderItem.item_name);
    let bestIndex = -1;
    let bestScore = 0;
    invoiceItems.forEach((item, index) => {
      if (used.has(index)) return;
      // Si ambos lados tienen SKU y no coinciden, no se fuerza un match por una descripción genérica.
      if (sku && normalizeSku(item.sku)) return;
      const score = textSimilarity(orderName, normalize(item.description || ''));
      if (score > bestScore) { bestScore = score; bestIndex = index; }
    });
    return bestScore >= 0.62 ? bestIndex : -1;
  }

  function textSimilarity(a, b) {
    const stop = new Set(['producto','articulo','artículo','insumo','unidad','unidades','pack','caja','bolsa','litro','litros']);
    const tokenize = (value) => String(value || '').split(/\s+/).filter((token) => token.length >= 3 && !stop.has(token));
    const tokensA = new Set(tokenize(a));
    const tokensB = new Set(tokenize(b));
    if (!tokensA.size || !tokensB.size) return 0;
    const intersection = [...tokensA].filter((token) => tokensB.has(token)).length;
    return intersection / Math.max(tokensA.size, tokensB.size);
  }

  function unreadableInvoiceLine(order, orderItem) {
    const pricing = comparisonPriceForOrderItem(order, orderItem);
    return {
      key: orderItem.id,
      result: 'partial',
      order_item_id: orderItem.id,
      item_name: orderItem.item_name,
      sku: orderItem.item_sku || '',
      order_quantity: number(orderItem.quantity),
      invoice_quantity: null,
      order_unit_price: pricing.unit,
      order_unit_price_original: pricing.originalUnit,
      invoice_unit_price: null,
      order_line_total: pricing.line,
      order_line_total_original: pricing.originalLine,
      invoice_line_total: null,
      issues: [],
      notes: ['No se pudo estructurar esta línea desde el PDF']
    };
  }

  function compareInvoiceLine(order, orderItem, invoiceItem) {
    const pricing = comparisonPriceForOrderItem(order, orderItem);
    if (!invoiceItem) {
      return {
        key: orderItem.id,
        result: 'missing',
        order_item_id: orderItem.id,
        item_name: orderItem.item_name,
        sku: orderItem.item_sku || '',
        order_quantity: number(orderItem.quantity),
        invoice_quantity: null,
        order_unit_price: pricing.unit,
        order_unit_price_original: pricing.originalUnit,
        invoice_unit_price: null,
        order_line_total: pricing.line,
        order_line_total_original: pricing.originalLine,
        invoice_line_total: null,
        issues: ['Artículo pedido no encontrado en la factura'],
        notes: []
      };
    }
    const issues = [];
    const notes = [];
    const invoiceQty = nullableNumber(invoiceItem.quantity);
    const invoiceUnit = nullableNumber(invoiceItem.unit_price);
    const invoiceLine = nullableNumber(invoiceItem.line_total);
    const orderQty = number(orderItem.quantity);
    const finalUnit = pricing.unit;
    const listUnit = pricing.listUnit == null ? finalUnit : number(pricing.listUnit);
    const finalLine = pricing.line;
    const grossLine = roundMoney(orderQty * listUnit);
    const hasDiscount = number(orderItem.discount_percent) > 0 && Math.abs(listUnit - finalUnit) > moneyTolerance(finalUnit);

    if (invoiceQty != null && Math.abs(invoiceQty - orderQty) > 0.01) issues.push('Cantidad diferente');
    if (invoiceUnit != null) {
      const matchesFinal = Math.abs(invoiceUnit - finalUnit) <= moneyTolerance(finalUnit);
      const matchesList = hasDiscount && Math.abs(invoiceUnit - listUnit) <= moneyTolerance(listUnit);
      if (!matchesFinal && !matchesList) issues.push('Precio unitario diferente');
      else if (matchesList && !matchesFinal) notes.push('La factura muestra precio de lista; el descuento debe reflejarse en el total');
    }
    if (invoiceLine != null) {
      const matchesFinal = Math.abs(invoiceLine - finalLine) <= moneyTolerance(finalLine);
      const matchesGross = hasDiscount && Math.abs(invoiceLine - grossLine) <= moneyTolerance(grossLine);
      if (!matchesFinal && !matchesGross) issues.push('Importe de línea diferente');
      else if (matchesGross && !matchesFinal && !notes.length) notes.push('La línea está expresada antes del descuento');
    }
    const unreadable = invoiceQty == null || invoiceUnit == null || invoiceLine == null;
    return {
      key: orderItem.id,
      result: issues.length ? 'difference' : (unreadable ? 'partial' : 'ok'),
      order_item_id: orderItem.id,
      item_name: orderItem.item_name,
      sku: orderItem.item_sku || invoiceItem.sku || '',
      order_quantity: orderQty,
      invoice_quantity: invoiceQty,
      order_unit_price: finalUnit,
      order_unit_price_original: pricing.originalUnit,
      invoice_unit_price: invoiceUnit,
      order_line_total: finalLine,
      order_line_total_original: pricing.originalLine,
      invoice_line_total: invoiceLine,
      issues,
      notes
    };
  }

  function nullableNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function moneyTolerance(reference) {
    return Math.max(1, Math.abs(number(reference)) * INVOICE_MONEY_TOLERANCE_PERCENT / 100);
  }

  async function openInvoice(invoiceId) {
    const invoice = invoiceById(invoiceId);
    if (!invoice) return;
    S.selectedInvoiceId = invoiceId;
    resetInvoiceDetailState();
    renderInvoiceDetail(invoice);
    M.invoiceDetail.show();
    if (invoice.matched_order_id) await syncSelectedInvoiceComparison(invoice);
    // Las facturas cargadas antes de incorporar OCR conservan el texto vacío en la base.
    // Al abrirlas, la app intenta releerlas automáticamente una sola vez por sesión.
    window.setTimeout(() => maybeAutoRunInvoiceOcr(invoice), 350);
  }

  function invoiceNeedsOcr(invoice) {
    const text = String(invoice?.extracted_text || '').trim();
    const parsedItems = Array.isArray(invoice?.parsed_items) ? invoice.parsed_items : [];
    return !text || text.length < 80 || (!parsedItems.length && invoice?.comparison_status === 'sin_lectura');
  }

  async function maybeAutoRunInvoiceOcr(invoice) {
    if (!invoice || !isFullAdmin() || !invoiceNeedsOcr(invoice)) return;
    if (S.invoiceOcrRunning || S.invoiceOcrAutoAttempts.has(invoice.id)) return;
    S.invoiceOcrAutoAttempts.add(invoice.id);
    setInvoiceOcrStatus('El PDF no tiene texto incorporado. Iniciando lectura inteligente automática…', 'info', true);
    await reprocessSelectedInvoiceWithOcr({ automatic: true });
  }

  function setInvoiceOcrStatus(message = '', type = 'info', busy = false) {
    if (!E.invoiceOcrStatus) return;
    if (!message) {
      E.invoiceOcrStatus.className = 'alert d-none mb-3';
      E.invoiceOcrStatus.innerHTML = '';
      return;
    }
    E.invoiceOcrStatus.className = `alert alert-${type} mb-3`;
    E.invoiceOcrStatus.innerHTML = `${busy ? '<span class="spinner-border spinner-border-sm me-2" role="status"></span>' : '<i class="bi bi-info-circle me-2"></i>'}${eh(message)}`;
  }

  function renderInvoiceDetail(invoice) {
    const order = S.orders.find((item) => item.id === invoice.matched_order_id) || null;
    const service = order ? serviceById(order.service_id) : null;
    const summary = order ? compareInvoiceAgainstOrder(invoice, order) : normalizeInvoiceComparisonSummary(invoice.comparison_summary, invoice.comparison_status);
    E.invoiceDetailTitle.textContent = invoice.invoice_number ? `Factura ${invoice.invoice_number}` : invoice.file_name;
    E.invoiceDetailSubtitle.textContent = `${invoice.file_name} · ${invoiceHasPrintedOrderReferenceMatch(invoice) ? 'Pedido detectado en factura' : invoiceMethodLabel(invoice.match_method)} · ${invoiceExtractionLabel(summary)}`;
    E.invoiceRawText.textContent = invoice.extracted_text || 'No se pudo extraer texto del PDF.';
    E.invoiceMatchConfidence.textContent = invoice.match_method === 'manual' ? 'Manual' : `${Math.round(number(invoice.match_score))}%`;
    E.invoiceMatchConfidence.className = `invoice-confidence-pill is-${invoiceStatusClass(invoice.comparison_status)}`;

    const meta = [
      ['Proveedor', invoice.supplier_name || 'No identificado'],
      ['CUIT', invoice.supplier_tax_id || 'No detectado'],
      ['Fecha factura', invoice.invoice_date ? new Intl.DateTimeFormat('es-AR').format(new Date(`${invoice.invoice_date}T12:00:00`)) : 'No detectada'],
      ['Total facturado', invoice.total_amount == null ? 'No detectado' : formatCurrency(invoice.total_amount)],
      ['Subtotal', invoice.subtotal == null ? 'No detectado' : formatCurrency(invoice.subtotal)],
      ['Impuestos', invoice.tax_amount == null ? 'No detectados' : formatCurrency(invoice.tax_amount)],
      ['PDF', `${invoice.pdf_page_count || 0} páginas · ${formatFileSize(invoice.file_size)}`],
      ['Lectura', invoiceExtractionLabel(summary, true)],
      ['Cargada', dtf.format(new Date(invoice.created_at))]
    ];
    E.invoiceDetailMeta.innerHTML = meta.map(([label, value]) => `<div class="order-meta-card"><div class="order-meta-label">${eh(label)}</div><div class="order-meta-value">${eh(value)}</div></div>`).join('');

    populateInvoiceOrderSelect(invoice.matched_order_id);
    renderInvoiceCandidateHints(invoice);
    renderInvoicePriceReferencePanel(order);
    renderInvoiceAnalysisSummary(invoice, summary, order, service);
    renderInvoiceComparison(summary);
    E.toggleInvoiceReviewedButton.innerHTML = invoice.reviewed
      ? '<i class="bi bi-arrow-counterclockwise me-2"></i>Marcar pendiente'
      : '<i class="bi bi-check2-square me-2"></i>Marcar revisada';
    E.toggleInvoiceReviewedButton.classList.toggle('btn-outline-success', !invoice.reviewed);
    E.toggleInvoiceReviewedButton.classList.toggle('btn-outline-secondary', invoice.reviewed);
    E.invoiceDetailError.classList.add('d-none');
  }

  function renderInvoicePriceReferencePanel(order) {
    if (!E.invoicePriceReferencePanel) return;
    E.invoicePriceReferencePanel.classList.toggle('d-none', !order);
    if (!order) return;
    const reference = invoicePriceReference(order);
    E.invoicePriceReferenceOrder.textContent = `${order.order_code} · ${serviceById(order.service_id)?.name || 'Servicio'}`;
    E.invoicePriceReferenceStatus.innerHTML = reference
      ? `<span class="badge text-bg-info"><i class="bi bi-clock-history me-1"></i>Lista histórica activa</span><span>${eh(reference.source_file || 'Archivo')} · ${number(reference.applied_count)} aplicado${number(reference.applied_count) === 1 ? '' : 's'}${number(reference.missing_count) ? ` · ${number(reference.missing_count)} sin coincidencia` : ''}</span>`
      : '<span class="text-secondary">Usa los precios originales guardados en el pedido.</span>';
    E.invoicePriceReferenceClearButton.classList.toggle('d-none', !reference);
    if (!S.invoicePriceReferenceDraft) E.invoicePriceReferencePreview.classList.add('d-none');
  }

  function clearInvoicePriceReferenceDraft() {
    S.invoicePriceReferenceDraft = null;
    E.invoicePriceReferenceFile.value = '';
    E.invoicePriceReferencePreview.classList.add('d-none');
    E.invoicePriceReferencePreview.innerHTML = '';
    E.invoicePriceReferenceDraftActions.classList.add('d-none');
    E.invoicePriceReferenceDraftActions.classList.remove('d-flex');
  }

  async function handleInvoicePriceReferenceFile() {
    const file = E.invoicePriceReferenceFile.files?.[0];
    if (!file) return clearInvoicePriceReferenceDraft();
    const invoice = invoiceById(S.selectedInvoiceId);
    const order = invoice ? S.orders.find((item) => item.id === invoice.matched_order_id) : null;
    if (!order) return toast('Primero vinculá la factura con un pedido.', 'error');
    if (!window.XLSX) return toast('No está disponible el lector de Excel. Recargá la aplicación.', 'error');
    const extension = String(file.name.split('.').pop() || '').toLowerCase();
    if (!['xlsx', 'xls', 'xlsb', 'csv'].includes(extension)) return toast('La lista debe ser XLSX, XLS, XLSB o CSV.', 'error');
    if (file.size > 20 * 1024 * 1024) return toast('La lista supera los 20 MB.', 'error');
    buttonBusy(E.invoicePriceReferencePickButton, true, 'Analizando...');
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: false, cellNF: false, cellText: true });
      const sheets = (workbook.SheetNames || []).map(sheetName => {
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: true });
        const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true, blankrows: true });
        return { sheetName, rows, rawRows, detection: detectPriceImportStructure(rows) };
      });
      if (!sheets.length) throw new Error('La lista está vacía.');
      const ranked = sheets.map((sheet,index) => ({index,rank:sheet.detection.score + (sheet.detection.confident ? 1000 : 0)})).sort((a,b)=>b.rank-a.rank);
      S.invoicePriceReferenceDraft = { orderId: order.id, fileName: file.name, sheets, sheetIndex: ranked[0].index, mode: '', reference: null, preview: [] };
      configureInvoiceReferenceSheet(order);
    } catch (error) {
      console.error(error);
      clearInvoicePriceReferenceDraft();
      toast(error.message || 'No se pudo leer la lista histórica.', 'error');
    } finally {
      buttonBusy(E.invoicePriceReferencePickButton, false);
    }
  }

  function configureInvoiceReferenceSheet(order) {
    const draft = S.invoicePriceReferenceDraft;
    const sheet = draft.sheets[draft.sheetIndex];
    draft.headerRow = sheet.detection.headerRow;
    draft.skuColumn = sheet.detection.skuColumn;
    draft.priceColumn = sheet.detection.priceColumn;
    renderInvoicePriceReferencePreview(order);
  }

  function rebuildInvoiceReference(order) {
    const draft = S.invoicePriceReferenceDraft;
    const sheet = draft.sheets[draft.sheetIndex];
    const prices = new Map(), conflicts = new Set();
    sheet.rows.slice(draft.headerRow + 1).forEach((row,index) => {
      const key = skuKey(row[draft.skuColumn]);
      const raw = sheet.rawRows[draft.headerRow + 1 + index]?.[draft.priceColumn];
      const parsed = parseSpreadsheetPrice(typeof raw === 'number' ? raw : row[draft.priceColumn]);
      if (!key || !parsed.valid || parsed.value <= 0) return;
      if (prices.has(key) && prices.get(key) !== parsed.value) conflicts.add(key);
      prices.set(key, parsed.value);
    });
    const items = itemsForOrder(order.id), referenceItems = {};
    let applied = 0, missing = 0;
    draft.preview = items.map(item => {
      const key = skuKey(item.item_sku), listPrice = prices.get(key);
      const matched = Boolean(key && listPrice != null && !conflicts.has(key) && draft.mode && draft.skuColumn >= 0 && draft.priceColumn >= 0 && draft.skuColumn !== draft.priceColumn);
      if (!matched) { missing++; return {item,matched:false,reason: conflicts.has(key) ? 'SKU duplicado con precios distintos' : 'Conserva original'}; }
      const discountPercent = order.pickup_at_naon === true ? (item.discount_percent == null ? number(order.discount_percent_snapshot ?? NAON_DISCOUNT_PERCENT) : number(item.discount_percent)) : 0;
      const netPrice = ['gross','gross_net'].includes(draft.mode) ? roundMoney(listPrice / 1.21) : listPrice;
      const effectiveDiscount = ['net','gross_net'].includes(draft.mode) ? 0 : discountPercent;
      const finalUnit = roundMoney(netPrice * (1-effectiveDiscount/100));
      referenceItems[item.id] = {sku:item.item_sku || '',list_unit_price: ['net','gross_net'].includes(draft.mode) && discountPercent > 0 && discountPercent < 100 ? roundMoney(finalUnit/(1-discountPercent/100)) : netPrice,final_unit_price:finalUnit,discount_percent:effectiveDiscount};
      applied++;
      return {item,matched:true,listPrice,finalUnit,discountPercent:effectiveDiscount};
    });
    draft.reference = {source_file:draft.fileName,source_sheet:sheet.sheetName,header_row:draft.headerRow+1,price_column:draft.priceColumn+1,price_header:String(sheet.rows[draft.headerRow]?.[draft.priceColumn] || ''),price_mode:draft.mode,applied_at:new Date().toISOString(),applied_count:applied,missing_count:missing,items:referenceItems};
  }

  function renderInvoicePriceReferencePreview(order) {
    const draft = S.invoicePriceReferenceDraft;
    if (!draft || draft.orderId !== order.id) return;
    rebuildInvoiceReference(order);
    const sheet = draft.sheets[draft.sheetIndex];
    const header = sheet.rows[draft.headerRow] || [];
    const options = (selected) => '<option value="-1">Seleccionar</option>' + Array.from({length:Math.max(header.length, ...sheet.rows.slice(draft.headerRow,draft.headerRow+5).map(r=>r.length))},(_,i)=>`<option value="${i}" ${i===selected?'selected':''}>${columnLetter(i)} · ${eh(header[i] || 'Sin encabezado')}</option>`).join('');
    const original = number(order.total_amount);
    const matchedTotal = roundMoney(original + draft.preview.reduce((sum,row)=>sum+(row.matched?roundMoney(number(row.item.quantity)*row.finalUnit)-number(row.item.line_total):0),0));
    const invoice = invoiceById(S.selectedInvoiceId);
    const invoiceNet = invoiceNetValue(invoice).net;
    E.invoicePriceReferencePreview.classList.remove('d-none');
    E.invoicePriceReferenceDraftActions.classList.remove('d-none');
    E.invoicePriceReferenceDraftActions.classList.add('d-flex');
    E.invoicePriceReferenceApplyButton.disabled = !draft.reference.applied_count || !draft.mode;
    E.invoicePriceReferencePreview.innerHTML = `<div class="p-3 border-bottom"><strong>${eh(draft.fileName)}</strong><div class="row g-2 mt-1"><div class="col-md-3"><label>Hoja</label><select class="form-select form-select-sm" data-ref-field="sheetIndex">${draft.sheets.map((sh,i)=>`<option value="${i}" ${i===draft.sheetIndex?'selected':''}>${eh(sh.sheetName)}</option>`).join('')}</select></div><div class="col-md-2"><label>Fila encabezado</label><input type="number" min="1" max="${sheet.rows.length}" value="${draft.headerRow+1}" class="form-control form-control-sm" data-ref-field="headerRow"></div><div class="col-md-3"><label>Columna SKU</label><select class="form-select form-select-sm" data-ref-field="skuColumn">${options(draft.skuColumn)}</select></div><div class="col-md-4"><label>Columna precio unitario</label><select class="form-select form-select-sm" data-ref-field="priceColumn">${options(draft.priceColumn)}</select></div><div class="col-12"><label>Tipo de precio de la lista (obligatorio)</label><select class="form-select form-select-sm" data-ref-field="mode"><option value="">Seleccionar</option><option value="list" ${draft.mode==='list'?'selected':''}>Sin IVA, antes del descuento Naón</option><option value="net" ${draft.mode==='net'?'selected':''}>Sin IVA, descuento ya incluido / no aplicar otro descuento</option><option value="gross" ${draft.mode==='gross'?'selected':''}>Con IVA 21%, antes del descuento Naón</option><option value="gross_net" ${draft.mode==='gross_net'?'selected':''}>Con IVA 21%, descuento ya incluido / no aplicar otro</option></select></div></div></div><div class="invoice-price-reference-preview-head"><div><strong>Original: ${eh(formatCurrency(original))}</strong><span>${draft.reference.applied_count} coincidencias · ${draft.reference.missing_count} conservan original</span><span>Variación: ${eh(formatSignedCurrency(matchedTotal-original))}</span></div><div><strong>Referencia: ${eh(formatCurrency(matchedTotal))}</strong><small>Total c/IVA: ${eh(formatCurrency(totalWithVat(matchedTotal)))}</small><small>Factura sin IVA: ${invoiceNet==null?'No leído':eh(formatCurrency(invoiceNet))} · Δ ${invoiceNet==null?'—':eh(formatSignedCurrency(invoiceNet-matchedTotal))}</small></div></div>${matchedTotal<original-0.01?'<div class="alert alert-warning m-2">La referencia reduce el subtotal original. Verificá la columna, el descuento y los precios antes de aplicar.</div>':''}<div class="table-responsive"><table class="table table-sm align-middle mb-0"><thead><tr><th>Insumo / SKU</th><th>Cantidad</th><th>Original unit.</th><th>Lista unit.</th><th>Referencia unit.</th><th>Variación de línea</th></tr></thead><tbody>${draft.preview.map(row=>`<tr><td><strong>${eh(row.item.item_name)}</strong><small class="d-block">${eh(row.item.item_sku || '—')}</small></td><td>${eh(formatQty(row.item.quantity))}</td><td>${eh(formatCurrency(row.item.unit_price))}</td><td>${row.matched?eh(formatCurrency(row.listPrice)):'—'}</td><td>${row.matched?eh(formatCurrency(row.finalUnit))+'<small class="d-block">Descuento aplicado: '+eh(formatPercent(row.discountPercent))+'</small>':eh(row.reason)}</td><td>${row.matched?eh(formatSignedCurrency(roundMoney(number(row.item.quantity)*row.finalUnit)-number(row.item.line_total))):'—'}</td></tr>`).join('')}</tbody></table></div>`;
    E.invoicePriceReferencePreview.querySelectorAll('[data-ref-field]').forEach(el=>el.addEventListener('change',()=>{
      const field=el.dataset.refField;
      draft[field]=field==='mode'?el.value:field==='headerRow'?Math.max(0,Math.min(sheet.rows.length-1,Number(el.value)-1)):Number(el.value);
      if(field==='sheetIndex'){configureInvoiceReferenceSheet(order);return;}
      if(field==='headerRow'){const d=detectColumnsInHeader(sheet.rows[draft.headerRow]||[]);draft.skuColumn=d.skuColumn;draft.priceColumn=d.priceColumn;}
      renderInvoicePriceReferencePreview(order);
    }));
  }

  async function applyInvoicePriceReferenceDraft() {
    const draft = S.invoicePriceReferenceDraft;
    if (!draft || !isFullAdmin() || !draft.reference?.applied_count || !draft.mode) return;
    const order = S.orders.find(item=>item.id===draft.orderId);
    const invoice = invoiceById(S.selectedInvoiceId);
    if (!order || invoice?.matched_order_id !== order.id) return;
    const delta = roundMoney(draft.preview.reduce((sum,row)=>sum+(row.matched?roundMoney(number(row.item.quantity)*row.finalUnit)-number(row.item.line_total):0),0));
    if (delta < -0.01 && !confirm(`La lista reduce el subtotal en ${formatCurrency(-delta)}. ¿Confirmás que la columna y los descuentos son correctos?`)) return;
    buttonBusy(E.invoicePriceReferenceApplyButton, true, 'Aplicando...');
    try {
      const { error } = await S.sb.rpc('admin_set_order_invoice_price_reference', { p_order_id: draft.orderId, p_reference: draft.reference });
      if (error) throw error;
      const selectedInvoiceId = S.selectedInvoiceId;
      clearInvoicePriceReferenceDraft();
      await refreshAdmin(false);
      const invoice = invoiceById(selectedInvoiceId);
      if (invoice) {
        S.selectedInvoiceId = selectedInvoiceId;
        await syncSelectedInvoiceComparison(invoice);
        renderInvoiceDetail(invoiceById(selectedInvoiceId) || invoice);
      }
      renderInvoices();
      toast('Lista histórica aplicada sólo como referencia de conciliación. El pedido y el catálogo no fueron modificados.', 'success');
    } catch (error) {
      console.error(error);
      const message = String(error?.message || '');
      toast(message.includes('admin_set_order_invoice_price_reference') || message.includes('schema cache') ? 'Falta ejecutar actualizar-facturacion-periodos-iva.sql en Supabase.' : (message || 'No se pudo aplicar la lista histórica.'), 'error');
    } finally {
      buttonBusy(E.invoicePriceReferenceApplyButton, false);
    }
  }

  async function clearInvoiceOrderPriceReference() {
    const invoice = invoiceById(S.selectedInvoiceId);
    const order = invoice ? S.orders.find((item) => item.id === invoice.matched_order_id) : null;
    if (!order || !invoicePriceReference(order) || !confirm('¿Quitar la lista histórica de este pedido? La comparación volverá a usar los precios originales guardados.')) return;
    buttonBusy(E.invoicePriceReferenceClearButton, true, 'Quitando...');
    try {
      const { error } = await S.sb.rpc('admin_set_order_invoice_price_reference', { p_order_id: order.id, p_reference: null });
      if (error) throw error;
      const selectedInvoiceId = S.selectedInvoiceId;
      await refreshAdmin(false);
      const updatedInvoice = invoiceById(selectedInvoiceId);
      if (updatedInvoice) {
        await syncSelectedInvoiceComparison(updatedInvoice);
        renderInvoiceDetail(invoiceById(selectedInvoiceId) || updatedInvoice);
      }
      renderInvoices();
      toast('Referencia histórica eliminada. La comparación vuelve a los precios originales del pedido.', 'success');
    } catch (error) {
      console.error(error);
      toast(error.message || 'No se pudo quitar la referencia histórica.', 'error');
    } finally {
      buttonBusy(E.invoicePriceReferenceClearButton, false);
    }
  }

  function invoiceExtractionLabel(summary, detailed = false) {
    const method = summary?.extraction_method;
    if (method === 'ia_pdf') {
      const confidence = summary?.extraction_confidence == null ? '' : ` · confianza ${Math.round(number(summary.extraction_confidence))}%`;
      const corrected = summary?.reading_corrected_manually ? ' · corregida manualmente' : '';
      return detailed ? `Lectura inteligente del PDF${confidence}${corrected}` : 'Lectura inteligente';
    }
    if (method === 'ocr') {
      const confidence = summary?.extraction_confidence == null ? '' : ` · confianza ${Math.round(number(summary.extraction_confidence))}%`;
      const corrected = summary?.reading_corrected_manually ? ' · corregida manualmente' : '';
      return detailed ? `OCR automático${confidence}${corrected}` : 'Lectura OCR';
    }
    if (summary?.reading_corrected_manually) return 'Lectura corregida manualmente';
    if (method === 'texto_pdf') return detailed ? 'Texto incorporado en el PDF' : 'Texto PDF';
    return 'Método no registrado';
  }

  function formatFileSize(bytes) {
    const value = number(bytes);
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} KB`;
    return `${(value / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
  }

  function populateInvoiceOrderSelect(selectedId = '') {
    const options = [...S.orders]
      .filter((order) => order.status !== 'cancelado' || order.id === selectedId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((order) => {
        const service = serviceById(order.service_id);
        const comparable = invoiceComparisonOrderTotal(order);
        return `<option value="${ea(order.id)}" ${order.id === selectedId ? 'selected' : ''}>${eh(order.order_code)} · ${eh(service?.name || 'Servicio')} · ${eh(formatCurrency(comparable))} · ${eh(new Intl.DateTimeFormat('es-AR').format(new Date(order.created_at)))}</option>`;
      }).join('');
    E.invoiceOrderSelect.innerHTML = `<option value="">Sin pedido vinculado</option>${options}`;
    E.invoiceOrderSelect.value = selectedId || '';
  }

  function renderInvoiceCandidateHints(invoice) {
    const candidates = Array.isArray(invoice.match_candidates) ? invoice.match_candidates : [];
    const printedCandidate = candidates.find((candidate) => candidate.reasons?.some((reason) => /pedido impreso en factura/i.test(reason)));
    const printedAlert = printedCandidate
      ? `<div class="invoice-printed-order-alert"><i class="bi bi-link-45deg"></i><div><strong>Pedido detectado en la factura: ${eh(printedCandidate.order_code || 'Pedido')}</strong><span>${eh(printedCandidate.service_name || '')} · referencia impresa reconocida en el PDF.</span></div><button class="btn btn-sm btn-primary" type="button" data-invoice-candidate="${ea(printedCandidate.order_id)}">Usar este pedido</button></div>`
      : '';
    E.invoiceCandidateHints.innerHTML = printedAlert + (candidates.length
      ? `<div class="invoice-candidate-label">${printedCandidate ? 'Otras señales de coincidencia' : 'Sugerencias del análisis'}</div><div class="invoice-candidate-list">${candidates.map((candidate) => `<button class="invoice-candidate" type="button" data-invoice-candidate="${ea(candidate.order_id)}"><strong>${eh(candidate.order_code || 'Pedido')}</strong><span>${eh(candidate.service_name || '')} · ${eh(formatCurrency(candidate.total_amount))}</span><em>${Math.round(number(candidate.score))}%${candidate.reasons?.length ? ` · ${eh(candidate.reasons.join(', '))}` : ''}</em></button>`).join('')}</div>`
      : '<div class="text-secondary small">No hubo candidatos confiables. Seleccioná el pedido manualmente.</div>');
    E.invoiceCandidateHints.querySelectorAll('[data-invoice-candidate]').forEach((button) => {
      button.addEventListener('click', () => { E.invoiceOrderSelect.value = button.dataset.invoiceCandidate; });
    });
  }

  function renderInvoiceAnalysisSummary(invoice, summary, order, service) {
    const status = summary.status || invoice.comparison_status || 'pendiente';
    if (!order) {
      E.invoiceAnalysisSummary.innerHTML = `<div class="invoice-summary-card is-${invoiceStatusClass(status)}"><div><span class="eyebrow">Resultado</span><h6>${eh(INVOICE_STATUS_LABELS[status] || status)}</h6><p>No se pudo vincular esta factura con un pedido de manera confiable. Seleccioná uno para comparar.</p></div></div>`;
      return;
    }
    const comparisonBasis = summary.invoice_comparison_basis === 'subtotal_estimated' ? 'subtotal estimado' : 'subtotal';
    const basisLabel = `${comparisonBasis} de la factura`;
    const totalText = summary.invoice_total == null
      ? 'No se pudo leer un importe comparable de la factura.'
      : (summary.total_ok ? `El ${basisLabel} coincide.` : `Diferencia contra el ${basisLabel}: ${formatSignedCurrency(summary.total_difference)}.`);
    const fiscalNote = comparisonBasis === 'subtotal' && summary.invoice_document_total != null
      ? `<small>Total fiscal con impuestos: ${eh(formatCurrency(summary.invoice_document_total))}</small>`
      : '';
    const reference = invoicePriceReference(order);
    const referenceNote = reference ? `<div class="invoice-reference-note"><i class="bi bi-clock-history"></i><span>Comparación con lista <strong>${eh(reference.source_file || 'histórica')}</strong>. Pedido original: ${eh(formatCurrency(order.total_amount))}.${number(reference.missing_count) ? ` ${number(reference.missing_count)} artículo${number(reference.missing_count) === 1 ? '' : 's'} sin coincidencia conservaron el precio original.` : ''}</span></div>` : '';
    E.invoiceAnalysisSummary.innerHTML = `<div class="invoice-summary-card is-${invoiceStatusClass(status)}">
      <div><span class="eyebrow">Resultado</span><h6>${eh(INVOICE_STATUS_LABELS[status] || status)}</h6><p>${eh(totalText)} Pedido ${eh(order.order_code)} · ${eh(service?.name || 'Servicio')}.</p>${referenceNote}</div>
      <div class="invoice-summary-metrics"><span><strong>${summary.ok_count || 0}</strong> correctos</span><span><strong>${summary.difference_count || 0}</strong> diferencias</span><span><strong>${summary.missing_count || 0}</strong> faltantes</span><span><strong>${summary.extra_count || 0}</strong> extras</span></div>
      <div class="invoice-total-compare"><div><span>${reference ? 'Referencia pedido' : 'Pedido'}</span><strong>${eh(formatCurrency(summary.order_total ?? order.total_amount))}</strong><small>c/IVA: ${eh(formatCurrency(totalWithVat(summary.order_total ?? order.total_amount)))}</small></div><i class="bi bi-arrow-left-right"></i><div><span>${comparisonBasis === 'subtotal' ? 'Subtotal factura' : 'Subtotal factura estimado'}</span><strong>${summary.invoice_total == null ? 'No leído' : eh(formatCurrency(summary.invoice_total))}</strong>${fiscalNote}</div></div>
      <div class="invoice-difference-mini">${invoiceFinancialDifferences(summary)}</div>
    </div>`;
  }

  function formatSignedCurrency(value) {
    if (value == null) return 'No calculada';
    return `${number(value) > 0 ? '+' : ''}${formatCurrency(value)}`;
  }

  function normalizeInvoiceComparisonSummary(value, fallbackStatus) {
    const parsed = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    return { ...emptyInvoiceComparison(fallbackStatus || 'pendiente'), ...parsed, rows: Array.isArray(parsed.rows) ? parsed.rows : [] };
  }

  function renderInvoiceComparison(summary) {
    const rows = Array.isArray(summary.rows) ? summary.rows : [];
    E.invoiceComparisonBody.innerHTML = rows.map((row) => {
      const result = row.result || 'partial';
      const resultLabel = ({ ok: 'Coincide', difference: 'Diferencia', missing: 'No facturado', extra: 'No pedido', partial: 'Lectura parcial' })[result] || result;
      const resultClass = ({ ok: 'success', difference: 'danger', missing: 'warning', extra: 'warning', partial: 'secondary' })[result] || 'secondary';
      return `<tr class="invoice-comparison-row is-${ea(result)}">
        <td><strong>${eh(row.item_name || 'Artículo')}</strong><div class="table-subtitle">${row.sku ? `SKU ${eh(row.sku)}` : 'Sin SKU'}</div>${row.issues?.length ? `<div class="invoice-issues">${row.issues.map((issue) => `<span>${eh(issue)}</span>`).join('')}</div>` : ''}${row.notes?.length ? `<div class="invoice-notes">${row.notes.map((note) => `<span>${eh(note)}</span>`).join('')}</div>` : ''}</td>
        <td>${invoiceValuePair('Cantidad', row.order_quantity, 'qty')}</td>
        <td>${invoiceValuePair('Cantidad', row.invoice_quantity, 'qty')}</td>
        <td>${invoicePricePair(row.order_unit_price, row.invoice_unit_price, row.order_unit_price_original, 'Precio unitario')}</td>
        <td>${invoicePricePair(row.order_line_total, row.invoice_line_total, row.order_line_total_original, 'Importe')}</td>
        <td><span class="badge text-bg-${resultClass}">${eh(resultLabel)}</span></td>
      </tr>`;
    }).join('') || '<tr><td colspan="6"><div class="empty-inline">No hay artículos estructurados para comparar. Revisá el texto extraído o corregí la lectura.</div></td></tr>';
  }

  function invoiceValuePair(label, value, kind) {
    if (value == null) return '<span class="text-secondary">No leído</span>';
    return `<strong>${kind === 'qty' ? eh(formatQty(value)) : eh(value)}</strong><div class="table-subtitle">${eh(label)}</div>`;
  }

  function invoicePricePair(orderValue, invoiceValue, originalValue = null, label = 'Precio') {
    const changed = originalValue != null && orderValue != null && Math.abs(number(originalValue) - number(orderValue)) > 0.009;
    return `<div class="invoice-price-pair"><span>${eh(label)} pedido: <strong>${orderValue == null ? '—' : eh(formatCurrency(orderValue))}</strong></span>${changed ? `<small>Original guardado: ${eh(formatCurrency(originalValue))}</small>` : ''}<span>${eh(label)} factura: <strong>${invoiceValue == null ? 'No leído' : eh(formatCurrency(invoiceValue))}</strong></span></div>`;
  }

  async function syncSelectedInvoiceComparison(invoice) {
    const order = S.orders.find((item) => item.id === invoice.matched_order_id);
    if (!order) return;
    const comparison = compareInvoiceAgainstOrder(invoice, order);
    const stored = normalizeInvoiceComparisonSummary(invoice.comparison_summary, invoice.comparison_status);
    const changed = invoice.comparison_status !== comparison.status || JSON.stringify(stored.rows) !== JSON.stringify(comparison.rows) || stored.invoice_total !== comparison.invoice_total || stored.order_total !== comparison.order_total || stored.gross_difference !== comparison.gross_difference;
    if (!changed) return;
    invoice.comparison_status = comparison.status;
    invoice.comparison_summary = comparison;
    renderInvoiceDetail(invoice);
    try {
      const { error } = await S.sb.from('supplier_invoices').update({ comparison_status: comparison.status, comparison_summary: comparison }).eq('id', invoice.id);
      if (error) throw error;
      renderInvoices();
    } catch (error) {
      console.error(error);
    }
  }

  async function saveInvoiceManualMatch() {
    const invoice = invoiceById(S.selectedInvoiceId);
    if (!invoice) return;
    const orderId = E.invoiceOrderSelect.value || null;
    buttonBusy(E.saveInvoiceMatchButton, true, 'Comparando...');
    try {
      let comparison;
      let status;
      if (orderId) {
        const order = S.orders.find((item) => item.id === orderId);
        if (!order) throw new Error('El pedido seleccionado ya no existe.');
        comparison = compareInvoiceAgainstOrder(invoice, order);
        status = comparison.status;
      } else {
        status = invoice.extracted_text?.trim() ? 'sin_match' : 'sin_lectura';
        comparison = emptyInvoiceComparison(status);
        Object.assign(comparison, invoiceExtractionMetaFrom(invoice));
      }
      const update = {
        matched_order_id: orderId,
        match_method: orderId ? 'manual' : 'sin_match',
        match_score: orderId ? 100 : 0,
        comparison_status: status,
        comparison_summary: comparison,
        reviewed: false
      };
      const { data, error } = await S.sb.from('supplier_invoices').update(update).eq('id', invoice.id).select('*').single();
      if (error) throw error;
      replaceInvoiceState(data);
      renderInvoiceDetail(data);
      renderInvoices();
      toast(orderId ? 'Factura vinculada y comparada.' : 'Vinculación eliminada.', 'success');
    } catch (error) {
      console.error(error);
      showInvoiceDetailError(invoiceModuleErrorMessage(error));
    } finally {
      buttonBusy(E.saveInvoiceMatchButton, false);
    }
  }

  async function openInvoicePdfById(invoiceId, button = null) {
    const invoice = invoiceById(invoiceId);
    if (!invoice) return;
    if (button) buttonBusy(button, true, 'Abriendo...');
    try {
      const { data, error } = await S.sb.storage.from(INVOICE_BUCKET).createSignedUrl(invoice.storage_path, 120);
      if (error) throw error;
      const opened = window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
      if (!opened) window.location.href = data.signedUrl;
    } catch (error) {
      console.error(error);
      toast(invoiceModuleErrorMessage(error), 'error');
    } finally {
      if (button) buttonBusy(button, false);
    }
  }

  async function openSelectedInvoicePdf() {
    await openInvoicePdfById(S.selectedInvoiceId, E.openInvoicePdfButton);
  }

  async function reprocessSelectedInvoiceWithOcr(options = {}) {
    const invoice = invoiceById(S.selectedInvoiceId);
    if (!invoice || !isFullAdmin() || S.invoiceOcrRunning) return;
    const automatic = Boolean(options?.automatic);
    S.invoiceOcrRunning = true;
    E.invoiceDetailError.classList.add('d-none');
    setInvoiceOcrStatus('Preparando lectura inteligente de la factura…', 'info', true);
    buttonBusy(E.reprocessInvoiceOcrButton, true, 'Analizando...');
    try {
      const { data: pdfBlob, error: downloadError } = await S.sb.storage.from(INVOICE_BUCKET).download(invoice.storage_path);
      if (downloadError) throw downloadError;
      const buffer = await pdfBlob.arrayBuffer();
      const analyzed = await analyzeInvoicePdf(buffer, invoice.file_name, {
        forceOcr: true,
        storagePath: invoice.storage_path,
        onProgress: (message) => {
          E.reprocessInvoiceOcrButton.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${eh(message)}`;
          setInvoiceOcrStatus(message, 'info', true);
        }
      });
      const parsed = analyzed.parsed;
      let selectedOrder = null;
      let match;
      if (invoice.match_method === 'manual' && invoice.matched_order_id) {
        selectedOrder = S.orders.find((item) => item.id === invoice.matched_order_id) || null;
        match = { score: 100, candidates: Array.isArray(invoice.match_candidates) ? invoice.match_candidates : [] };
      } else {
        match = findBestInvoiceOrderMatch(parsed, analyzed.extracted.text);
        selectedOrder = match.order || null;
      }
      const statusWithoutOrder = analyzed.extracted.text.trim() ? 'sin_match' : 'sin_lectura';
      const comparison = selectedOrder
        ? compareInvoiceAgainstOrder(parsed, selectedOrder)
        : emptyInvoiceComparison(statusWithoutOrder);
      applyInvoiceExtractionMeta(comparison, analyzed);
      comparison.order_reference_detected = parsed.orderReference || null;
      comparison.printed_reference_match = Boolean(match.printedReferenceMatch);
      const comparisonStatus = selectedOrder ? comparison.status : statusWithoutOrder;
      const update = {
        pdf_page_count: analyzed.extracted.pageCount,
        extracted_text: analyzed.extracted.text.slice(0, 250000),
        invoice_number: parsed.invoiceNumber || invoice.invoice_number || null,
        invoice_date: parsed.invoiceDate || invoice.invoice_date || null,
        supplier_name: parsed.supplierName || invoice.supplier_name || null,
        supplier_tax_id: parsed.supplierTaxId || invoice.supplier_tax_id || null,
        currency: parsed.currency || invoice.currency || 'ARS',
        subtotal: parsed.subtotal,
        tax_amount: parsed.taxAmount,
        total_amount: parsed.totalAmount,
        parsed_items: parsed.items,
        unmatched_lines: parsed.unmatchedLines,
        matched_order_id: selectedOrder?.id || null,
        match_score: invoice.match_method === 'manual' && selectedOrder ? 100 : number(match.score),
        match_method: invoice.match_method === 'manual' && selectedOrder ? 'manual' : (selectedOrder ? 'automatico' : 'sin_match'),
        match_candidates: match.candidates || [],
        comparison_status: comparisonStatus,
        comparison_summary: comparison,
        reviewed: false
      };
      const { data, error } = await S.sb.from('supplier_invoices').update(update).eq('id', invoice.id).select('*').single();
      if (error) throw error;
      replaceInvoiceState(data);
      renderInvoiceDetail(data);
      renderInvoices();
      setInvoiceOcrStatus(`Lectura terminada. Se detectaron ${(parsed.items || []).length} artículos.`, 'success', false);
      toast(`${automatic ? 'Lectura automática finalizada' : 'Factura reanalizada'}. Se detectaron ${(parsed.items || []).length} artículos.`, 'success');
    } catch (error) {
      console.error(error);
      const message = invoiceModuleErrorMessage(error);
      setInvoiceOcrStatus(message, 'danger', false);
      showInvoiceDetailError(message);
    } finally {
      S.invoiceOcrRunning = false;
      buttonBusy(E.reprocessInvoiceOcrButton, false);
    }
  }

  async function deleteInvoice(invoiceId) {
    if (!isFullAdmin()) return;
    const invoice = invoiceById(invoiceId);
    if (!invoice || !confirm(`¿Eliminar la factura ${invoice.invoice_number || invoice.file_name}? También se eliminará el PDF privado.`)) return;
    try {
      const { error } = await S.sb.from('supplier_invoices').delete().eq('id', invoice.id);
      if (error) throw error;
      const { error: storageError } = await S.sb.storage.from(INVOICE_BUCKET).remove([invoice.storage_path]);
      if (storageError) console.warn('No se pudo eliminar el archivo físico de la factura:', storageError);
      S.invoices = S.invoices.filter((item) => item.id !== invoice.id);
      if (S.selectedInvoiceId === invoice.id) M.invoiceDetail.hide();
      renderInvoices();
      toast(storageError ? 'Factura eliminada. El archivo privado deberá limpiarse desde Storage.' : 'Factura eliminada.', storageError ? 'info' : 'success');
    } catch (error) {
      console.error(error);
      const message = invoiceModuleErrorMessage(error);
      if (S.selectedInvoiceId === invoice.id) showInvoiceDetailError(message);
      else showInvoiceModuleError(message);
    }
  }

  async function toggleInvoiceReviewed() {
    const invoice = invoiceById(S.selectedInvoiceId);
    if (!invoice) return;
    E.toggleInvoiceReviewedButton.disabled = true;
    try {
      const next = !invoice.reviewed;
      const payload = { reviewed: next, reviewed_by: next ? S.profile.id : null, reviewed_at: next ? new Date().toISOString() : null };
      const { data, error } = await S.sb.from('supplier_invoices').update(payload).eq('id', invoice.id).select('*').single();
      if (error) throw error;
      replaceInvoiceState(data);
      renderInvoiceDetail(data);
      renderInvoices();
      toast(next ? 'Factura marcada como revisada.' : 'Factura marcada como pendiente.', 'success');
    } catch (error) {
      console.error(error);
      showInvoiceDetailError(invoiceModuleErrorMessage(error));
    } finally {
      E.toggleInvoiceReviewedButton.disabled = false;
    }
  }

  function startInvoiceReadingEdit() {
    const invoice = invoiceById(S.selectedInvoiceId);
    if (!invoice) return;
    S.invoiceReadingEditMode = true;
    S.invoiceReadingTotalDraft = invoice.total_amount ?? '';
    E.invoiceReadingTotal.value = S.invoiceReadingTotalDraft;
    S.invoiceReadingDraft = (Array.isArray(invoice.parsed_items) ? invoice.parsed_items : []).map((item, index) => ({
      key: `${index}-${Date.now()}`,
      sku: item.sku || '',
      description: item.description || '',
      quantity: item.quantity ?? '',
      unit_price: item.unit_price ?? '',
      line_total: item.line_total ?? ''
    }));
    E.invoiceReadingEditPanel.classList.remove('d-none');
    E.toggleInvoiceReadingEditButton.classList.add('d-none');
    renderInvoiceReadingEditor();
  }

  function cancelInvoiceReadingEdit() {
    S.invoiceReadingEditMode = false;
    S.invoiceReadingDraft = [];
    S.invoiceReadingTotalDraft = '';
    E.invoiceReadingTotal.value = '';
    E.invoiceReadingEditPanel.classList.add('d-none');
    E.toggleInvoiceReadingEditButton.classList.remove('d-none');
  }

  function addInvoiceReadingItem() {
    S.invoiceReadingDraft.push({ key: `${Date.now()}-${Math.random()}`, sku: '', description: '', quantity: '', unit_price: '', line_total: '' });
    renderInvoiceReadingEditor();
  }

  function renderInvoiceReadingEditor() {
    E.invoiceReadingItems.innerHTML = S.invoiceReadingDraft.map((item) => `<div class="invoice-reading-item" data-invoice-reading-key="${ea(item.key)}">
      <div><label class="form-label">SKU</label><input class="form-control" data-invoice-reading-field="sku" value="${ea(item.sku)}" placeholder="SKU"></div>
      <div class="invoice-reading-description"><label class="form-label">Descripción</label><input class="form-control" data-invoice-reading-field="description" value="${ea(item.description)}" placeholder="Artículo"></div>
      <div><label class="form-label">Cantidad</label><input class="form-control" type="number" step="0.01" min="0" data-invoice-reading-field="quantity" value="${ea(item.quantity)}"></div>
      <div><label class="form-label">Precio unitario</label><input class="form-control" type="number" step="0.01" min="0" data-invoice-reading-field="unit_price" value="${ea(item.unit_price)}"></div>
      <div><label class="form-label">Importe</label><input class="form-control" type="number" step="0.01" min="0" data-invoice-reading-field="line_total" value="${ea(item.line_total)}"></div>
      <button class="btn btn-outline-danger invoice-reading-remove" type="button" data-invoice-reading-remove="${ea(item.key)}" title="Quitar línea"><i class="bi bi-trash3"></i></button>
    </div>`).join('') || '<div class="empty-inline">No hay líneas. Agregá manualmente los artículos facturados.</div>';
  }

  function handleInvoiceReadingInput(event) {
    const input = event.target.closest('[data-invoice-reading-field]');
    if (!input) return;
    const row = input.closest('[data-invoice-reading-key]');
    const item = S.invoiceReadingDraft.find((entry) => String(entry.key) === String(row?.dataset.invoiceReadingKey));
    if (!item) return;
    item[input.dataset.invoiceReadingField] = input.value;
  }

  function handleInvoiceReadingClick(event) {
    const remove = event.target.closest('[data-invoice-reading-remove]');
    if (!remove) return;
    S.invoiceReadingDraft = S.invoiceReadingDraft.filter((item) => String(item.key) !== String(remove.dataset.invoiceReadingRemove));
    renderInvoiceReadingEditor();
  }

  async function saveInvoiceReading() {
    const invoice = invoiceById(S.selectedInvoiceId);
    if (!invoice) return;
    const parsedItems = S.invoiceReadingDraft
      .map((item) => ({
        sku: String(item.sku || '').trim() || null,
        description: String(item.description || '').trim() || String(item.sku || '').trim() || 'Artículo',
        quantity: nullableNumber(item.quantity),
        unit_price: nullableNumber(item.unit_price),
        line_total: nullableNumber(item.line_total),
        raw_line: 'Lectura corregida manualmente'
      }))
      .filter((item) => item.sku || item.description || item.quantity != null || item.line_total != null);
    buttonBusy(E.saveInvoiceReadingButton, true, 'Guardando...');
    try {
      const correctedTotal = nullableNumber(S.invoiceReadingTotalDraft);
      const order = S.orders.find((item) => item.id === invoice.matched_order_id) || null;
      const comparisonSource = { parsed_items: parsedItems, total_amount: correctedTotal, comparison_summary: invoice.comparison_summary };
      const comparison = order ? compareInvoiceAgainstOrder(comparisonSource, order) : emptyInvoiceComparison(invoice.extracted_text?.trim() ? 'sin_match' : 'sin_lectura');
      Object.assign(comparison, invoiceExtractionMetaFrom(invoice), { reading_corrected_manually: true });
      const status = comparison.status;
      const { data, error } = await S.sb.from('supplier_invoices').update({
        parsed_items: parsedItems,
        total_amount: correctedTotal,
        comparison_status: status,
        comparison_summary: comparison,
        reviewed: false
      }).eq('id', invoice.id).select('*').single();
      if (error) throw error;
      replaceInvoiceState(data);
      cancelInvoiceReadingEdit();
      renderInvoiceDetail(data);
      renderInvoices();
      toast('Lectura corregida y comparación actualizada.', 'success');
    } catch (error) {
      console.error(error);
      showInvoiceDetailError(invoiceModuleErrorMessage(error));
    } finally {
      buttonBusy(E.saveInvoiceReadingButton, false);
    }
  }

  function replaceInvoiceState(invoice) {
    const index = S.invoices.findIndex((item) => item.id === invoice.id);
    if (index >= 0) S.invoices[index] = invoice;
    else S.invoices.unshift(invoice);
    return invoice;
  }

  function showInvoiceDetailError(message) {
    E.invoiceDetailError.textContent = message;
    E.invoiceDetailError.classList.remove('d-none');
  }

  function resetInvoiceDetailState() {
    setInvoiceOcrStatus();
    S.invoiceReadingEditMode = false;
    S.invoiceReadingDraft = [];
    S.invoiceReadingTotalDraft = '';
    S.invoicePriceReferenceDraft = null;
    if (E.invoicePriceReferenceFile) E.invoicePriceReferenceFile.value = '';
    if (E.invoicePriceReferencePreview) E.invoicePriceReferencePreview.classList.add('d-none');
    if (E.invoicePriceReferenceDraftActions) { E.invoicePriceReferenceDraftActions.classList.add('d-none'); E.invoicePriceReferenceDraftActions.classList.remove('d-flex'); }
    if (E.invoiceReadingTotal) E.invoiceReadingTotal.value = '';
    if (E.invoiceReadingEditPanel) E.invoiceReadingEditPanel.classList.add('d-none');
    if (E.toggleInvoiceReadingEditButton) E.toggleInvoiceReadingEditButton.classList.remove('d-none');
    if (E.invoiceDetailError) {
      E.invoiceDetailError.textContent = '';
      E.invoiceDetailError.classList.add('d-none');
    }
  }

  function openPriceImport() {
    if (!canManageMasterData()) {
      toast('Solo el administrador puede actualizar precios.', 'error');
      return;
    }
    hidePriceImportError();
    if (!window.XLSX) {
      E.priceImportLibraryError.textContent = 'No se pudo cargar el lector de Excel. Revisá la conexión a internet y volvé a abrir la aplicación.';
      E.priceImportLibraryError.classList.remove('d-none');
    } else {
      E.priceImportLibraryError.classList.add('d-none');
    }
    if (!S.priceImportWorkbook) resetPriceImport(false);
    M.priceImport.show();
  }

  function clearPriceImportState() {
    S.priceImportWorkbook = null;
    S.priceImportRows = [];
    S.priceImportFileName = '';
    S.priceImportSheetName = '';
    S.priceImportComparison = null;
    S.priceImportSelected = new Set();
    S.priceImportFilter = 'changes';
    S.priceImportSearch = '';
  }

  function resetPriceImport(clearFile = true) {
    clearPriceImportState();
    if (clearFile && E.priceImportFile) E.priceImportFile.value = '';
    E.priceImportMapping.classList.add('d-none');
    E.priceImportResults.classList.add('d-none');
    E.priceImportAnalyzeButton.classList.add('d-none');
    E.priceImportApplyButton.classList.add('d-none');
    E.priceImportResetButton.classList.add('d-none');
    E.priceImportResultFilter.value = 'changes';
    E.priceImportSearch.value = '';
    E.priceImportResultsBody.innerHTML = '';
    E.priceImportPreviewHead.innerHTML = '';
    E.priceImportPreviewBody.innerHTML = '';
    E.priceImportSelectAll.checked = false;
    E.priceImportSelectAll.indeterminate = false;
    hidePriceImportError();
  }

  async function handlePriceImportFile() {
    hidePriceImportError();
    const file = E.priceImportFile.files?.[0];
    if (!file) {
      resetPriceImport(false);
      return;
    }
    if (!window.XLSX) {
      showPriceImportError('No está disponible el lector de Excel. Revisá la conexión y recargá la aplicación.');
      return;
    }
    const extension = String(file.name.split('.').pop() || '').toLowerCase();
    if (!['xlsx', 'xls', 'xlsb', 'csv'].includes(extension)) {
      showPriceImportError('El archivo debe ser XLSX, XLS, XLSB o CSV.');
      E.priceImportFile.value = '';
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      showPriceImportError('El archivo supera los 20 MB. Reducilo antes de cargarlo.');
      E.priceImportFile.value = '';
      return;
    }

    buttonBusy(E.priceImportAnalyzeButton, true, 'Leyendo archivo...');
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { cellDates: false, cellNF: false, cellText: true });
      if (!workbook?.SheetNames?.length) throw new Error('El archivo no contiene hojas legibles.');
      S.priceImportWorkbook = workbook;
      S.priceImportFileName = file.name;
      S.priceImportComparison = null;
      S.priceImportSelected = new Set();
      E.priceImportSheet.innerHTML = workbook.SheetNames.map((name) => `<option value="${ea(name)}">${eh(name)}</option>`).join('');
      E.priceImportSheet.value = workbook.SheetNames[0];
      E.priceImportFileSummary.textContent = `${file.name} · ${formatFileSize(file.size)}`;
      loadPriceImportSheet(workbook.SheetNames[0]);
      E.priceImportMapping.classList.remove('d-none');
      E.priceImportResults.classList.add('d-none');
      E.priceImportAnalyzeButton.classList.remove('d-none');
      E.priceImportApplyButton.classList.add('d-none');
      E.priceImportResetButton.classList.remove('d-none');
    } catch (error) {
      console.error(error);
      resetPriceImport(true);
      showPriceImportError(error.message || 'No se pudo leer el archivo de precios.');
    } finally {
      buttonBusy(E.priceImportAnalyzeButton, false);
    }
  }

  function handlePriceImportSheetChange() {
    if (!S.priceImportWorkbook) return;
    loadPriceImportSheet(E.priceImportSheet.value);
  }

  function loadPriceImportSheet(sheetName) {
    const sheet = S.priceImportWorkbook?.Sheets?.[sheetName];
    if (!sheet) {
      showPriceImportError('No se pudo leer la hoja seleccionada.');
      return;
    }
    S.priceImportSheetName = sheetName;
    S.priceImportRows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false
    });
    const detection = detectPriceImportStructure(S.priceImportRows);
    E.priceImportHeaderRow.max = Math.max(1, Math.min(500, S.priceImportRows.length || 1));
    E.priceImportHeaderRow.value = detection.headerRow + 1;
    populatePriceImportColumns(detection);
    E.priceImportMappingWarning.classList.toggle('d-none', detection.confident);
    E.priceImportMappingWarning.textContent = detection.confident
      ? ''
      : 'No se identificaron con suficiente seguridad las columnas. Revisá manualmente la fila de encabezados, SKU y precio antes de analizar.';
    renderPriceImportPreview();
    E.priceImportResults.classList.add('d-none');
    E.priceImportApplyButton.classList.add('d-none');
  }

  function handlePriceImportHeaderChange() {
    const headerIndex = Math.max(0, Math.min(S.priceImportRows.length - 1, Math.round(number(E.priceImportHeaderRow.value)) - 1));
    const detection = detectColumnsInHeader(S.priceImportRows[headerIndex] || []);
    populatePriceImportColumns({ headerRow: headerIndex, ...detection });
    E.priceImportMappingWarning.classList.toggle('d-none', detection.confident);
    E.priceImportMappingWarning.textContent = detection.confident
      ? ''
      : 'Seleccioná manualmente las columnas de SKU y precio.';
    renderPriceImportPreview();
  }

  function detectPriceImportStructure(rows) {
    let best = { headerRow: 0, skuColumn: -1, priceColumn: -1, descriptionColumn: -1, score: -1, confident: false };
    const maxRows = Math.min(rows.length, 50);
    for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
      const detected = detectColumnsInHeader(rows[rowIndex] || []);
      const nonEmpty = (rows[rowIndex] || []).filter((value) => String(value || '').trim()).length;
      const score = detected.score + Math.min(nonEmpty, 10);
      if (score > best.score) best = { headerRow: rowIndex, ...detected, score };
    }
    if (best.score < 0) return { headerRow: 0, skuColumn: -1, priceColumn: -1, descriptionColumn: -1, score: 0, confident: false };
    return best;
  }

  function detectColumnsInHeader(header) {
    let skuColumn = -1;
    let priceColumn = -1;
    let descriptionColumn = -1;
    let skuScore = 0;
    let priceScore = 0;
    let descriptionScore = 0;
    header.forEach((value, index) => {
      const skuCandidate = priceHeaderScore(value, 'sku');
      const priceCandidate = priceHeaderScore(value, 'price');
      const descriptionCandidate = priceHeaderScore(value, 'description');
      if (skuCandidate > skuScore) { skuScore = skuCandidate; skuColumn = index; }
      if (priceCandidate > priceScore) { priceScore = priceCandidate; priceColumn = index; }
      if (descriptionCandidate > descriptionScore) { descriptionScore = descriptionCandidate; descriptionColumn = index; }
    });
    if (descriptionColumn === skuColumn || descriptionColumn === priceColumn) descriptionColumn = -1;
    const confident = skuColumn >= 0 && priceColumn >= 0 && skuColumn !== priceColumn && skuScore >= 55 && priceScore >= 55;
    return { skuColumn, priceColumn, descriptionColumn, score: skuScore + priceScore + Math.min(descriptionScore, 40), confident };
  }

  function priceHeaderScore(value, kind) {
    const text = normalize(value).replace(/[^a-z0-9]+/g, ' ').trim();
    if (!text) return 0;
    const aliases = {
      sku: ['sku', 'codigo sku', 'cod sku', 'codigo articulo', 'cod articulo', 'codigo de articulo', 'cod de articulo', 'codigo producto', 'cod producto', 'codigo proveedor', 'codigo interno', 'referencia', 'codigo', 'cod'],
      price: ['precio unitario', 'precio lista', 'precio de lista', 'precio venta', 'precio de venta', 'precio neto', 'precio final', 'p unitario', 'p unit', 'precio', 'valor unitario', 'importe unitario', 'costo unitario', 'valor', 'importe', 'costo', 'price'],
      description: ['descripcion', 'producto', 'articulo', 'insumo', 'detalle', 'nombre', 'denominacion']
    }[kind] || [];
    let best = 0;
    aliases.forEach((alias, index) => {
      if (text === alias) best = Math.max(best, 100 - index);
      else if (text.startsWith(`${alias} `) || text.endsWith(` ${alias}`)) best = Math.max(best, 75 - Math.min(index, 20));
      else if (text.includes(alias)) best = Math.max(best, 55 - Math.min(index, 20));
    });
    if (kind === 'price' && /iva|lista|neto|unitario/.test(text) && /precio|valor|importe|costo/.test(text)) best += 12;
    if (kind === 'sku' && /barra|ean|upc/.test(text) && !text.includes('sku')) best = Math.min(best, 35);
    return best;
  }

  function populatePriceImportColumns(detection) {
    const headerIndex = Math.max(0, Math.min(S.priceImportRows.length - 1, number(E.priceImportHeaderRow.value) - 1));
    const header = S.priceImportRows[headerIndex] || [];
    const maxColumns = Math.max(header.length, ...S.priceImportRows.slice(headerIndex, headerIndex + 10).map((row) => row.length), 0);
    const options = Array.from({ length: maxColumns }, (_, index) => {
      const label = String(header[index] || '').trim() || 'Sin encabezado';
      return `<option value="${index}">${columnLetter(index)} · ${eh(label)}</option>`;
    }).join('');
    E.priceImportSkuColumn.innerHTML = '<option value="">Seleccionar...</option>' + options;
    E.priceImportPriceColumn.innerHTML = '<option value="">Seleccionar...</option>' + options;
    E.priceImportDescriptionColumn.innerHTML = '<option value="">No usar</option>' + options;
    if (detection.skuColumn >= 0) E.priceImportSkuColumn.value = String(detection.skuColumn);
    if (detection.priceColumn >= 0) E.priceImportPriceColumn.value = String(detection.priceColumn);
    if (detection.descriptionColumn >= 0) E.priceImportDescriptionColumn.value = String(detection.descriptionColumn);
  }

  function renderPriceImportPreview() {
    if (!S.priceImportRows.length) return;
    const headerIndex = Math.max(0, Math.min(S.priceImportRows.length - 1, Math.round(number(E.priceImportHeaderRow.value)) - 1));
    const skuColumn = optionalColumnIndex(E.priceImportSkuColumn.value);
    const priceColumn = optionalColumnIndex(E.priceImportPriceColumn.value);
    const descriptionColumn = optionalColumnIndex(E.priceImportDescriptionColumn.value);
    const selectedColumns = [...new Set([skuColumn, descriptionColumn, priceColumn].filter((index) => index >= 0))];
    const header = S.priceImportRows[headerIndex] || [];
    if (!selectedColumns.length) {
      E.priceImportPreviewHead.innerHTML = '';
      E.priceImportPreviewBody.innerHTML = '<tr><td class="text-secondary">Seleccioná las columnas para ver la vista previa.</td></tr>';
      E.priceImportPreviewCaption.textContent = '';
      return;
    }
    E.priceImportPreviewHead.innerHTML = `<tr>${selectedColumns.map((index) => `<th>${columnLetter(index)} · ${eh(header[index] || 'Sin encabezado')}</th>`).join('')}</tr>`;
    const previewRows = S.priceImportRows.slice(headerIndex + 1).filter((row) => row.some((value) => String(value || '').trim())).slice(0, 6);
    E.priceImportPreviewBody.innerHTML = previewRows.map((row) => `<tr>${selectedColumns.map((index) => `<td>${eh(row[index] ?? '')}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${selectedColumns.length}" class="text-secondary">No hay filas debajo del encabezado seleccionado.</td></tr>`;
    E.priceImportPreviewCaption.textContent = `${Math.max(0, S.priceImportRows.length - headerIndex - 1)} filas potenciales`;
  }

  function analyzePriceImport() {
    hidePriceImportError();
    if (!S.priceImportRows.length) {
      showPriceImportError('Primero cargá una lista de precios.');
      return;
    }
    const headerRow = Math.round(number(E.priceImportHeaderRow.value)) - 1;
    const skuColumn = optionalColumnIndex(E.priceImportSkuColumn.value);
    const priceColumn = optionalColumnIndex(E.priceImportPriceColumn.value);
    const descriptionColumn = optionalColumnIndex(E.priceImportDescriptionColumn.value);
    if (headerRow < 0 || headerRow >= S.priceImportRows.length) {
      showPriceImportError('La fila de encabezados no es válida.');
      return;
    }
    if (skuColumn < 0 || priceColumn < 0 || skuColumn === priceColumn) {
      showPriceImportError('Seleccioná columnas diferentes para SKU y precio.');
      return;
    }

    const comparison = buildPriceImportComparison({ headerRow, skuColumn, priceColumn, descriptionColumn });
    S.priceImportComparison = comparison;
    S.priceImportSelected = new Set(comparison.changes.map((row) => row.materialId));
    S.priceImportFilter = 'changes';
    S.priceImportSearch = '';
    E.priceImportResultFilter.value = 'changes';
    E.priceImportSearch.value = '';
    E.priceImportResults.classList.remove('d-none');
    E.priceImportApplyButton.classList.remove('d-none');
    renderPriceImportResults();
    E.priceImportResults.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildPriceImportComparison(mapping) {
    const { headerRow, skuColumn, priceColumn, descriptionColumn } = mapping;
    const fileGroups = new Map();
    const issues = [];
    const rows = S.priceImportRows.slice(headerRow + 1);
    rows.forEach((row, offset) => {
      const excelRow = headerRow + offset + 2;
      const rawSku = row[skuColumn];
      const sku = spreadsheetSku(rawSku);
      const description = descriptionColumn >= 0 ? String(row[descriptionColumn] || '').trim() : '';
      const parsedPrice = parseSpreadsheetPrice(row[priceColumn]);
      if (!sku && !String(row[priceColumn] || '').trim() && !description) return;
      if (!sku) {
        issues.push({ kind: 'issue', issueType: 'missing-sku', sku: '', name: description || 'Fila sin SKU', fileDescription: description, filePrice: parsedPrice.valid ? parsedPrice.value : null, rowNumber: excelRow, statusLabel: 'Fila sin SKU', detail: `Fila ${excelRow}: no tiene un SKU utilizable.` });
        return;
      }
      const key = skuKey(sku);
      const zeroPrice = parsedPrice.valid && roundMoney(parsedPrice.value) === 0;
      const entry = { sku, key, fileDescription: description, filePrice: parsedPrice.value, validPrice: parsedPrice.valid && !zeroPrice, rawPrice: row[priceColumn], rowNumber: excelRow };
      if (zeroPrice) {
        issues.push({ ...entry, kind: 'issue', issueType: 'zero-price', name: description || sku, statusLabel: 'Precio en cero', detail: `Fila ${excelRow}: el precio es $ 0 y se excluyó de la actualización para evitar un cambio accidental.` });
      }
      if (!fileGroups.has(key)) fileGroups.set(key, []);
      fileGroups.get(key).push(entry);
    });

    const canonicalFile = new Map();
    const fileKeysSeen = new Set(fileGroups.keys());
    fileGroups.forEach((entries, key) => {
      const valid = entries.filter((entry) => entry.validPrice);
      const invalid = entries.filter((entry) => !entry.validPrice);
      invalid.forEach((entry) => issues.push({ ...entry, kind: 'issue', issueType: 'invalid-price', name: entry.fileDescription || 'Precio inválido', statusLabel: 'Precio inválido', detail: `Fila ${entry.rowNumber}: el precio “${String(entry.rawPrice || '')}” no se pudo interpretar.` }));
      const distinctPrices = [...new Set(valid.map((entry) => roundMoney(entry.filePrice).toFixed(2)))];
      if (distinctPrices.length > 1) {
        const first = entries[0];
        issues.push({ ...first, kind: 'issue', issueType: 'conflicting-duplicate', name: first.fileDescription || first.sku, statusLabel: 'SKU duplicado con precios distintos', detail: `El SKU aparece ${entries.length} veces con precios diferentes: ${distinctPrices.map((price) => formatCurrency(price)).join(', ')}.` });
        return;
      }
      if (!valid.length) return;
      const canonical = valid[0];
      canonical.duplicateCount = entries.length;
      canonicalFile.set(key, canonical);
      if (entries.length > 1) {
        issues.push({ ...canonical, kind: 'issue', issueType: 'duplicate', name: canonical.fileDescription || canonical.sku, statusLabel: 'SKU repetido', detail: `El SKU aparece ${entries.length} veces con el mismo precio. Se usó la primera coincidencia válida.` });
      }
    });

    const appMap = new Map();
    const noSkuInApp = [];
    S.materials.forEach((material) => {
      const sku = spreadsheetSku(material.sku);
      if (!sku) {
        noSkuInApp.push({ kind: 'issue', issueType: 'app-without-sku', materialId: material.id, sku: '', name: material.name, currentPrice: roundMoney(material.unit_price), statusLabel: 'Insumo sin SKU', detail: 'No puede compararse hasta que se cargue un SKU en la app.', active: material.active !== false });
        return;
      }
      appMap.set(skuKey(sku), { ...material, comparableSku: sku });
    });

    const changes = [];
    const unchanged = [];
    const missingInFile = [];
    const matched = [];

    appMap.forEach((material, key) => {
      const fileEntry = canonicalFile.get(key);
      if (!fileEntry) {
        if (!fileKeysSeen.has(key)) {
          missingInFile.push({ kind: 'missing-file', materialId: material.id, sku: material.comparableSku, name: material.name, currentPrice: roundMoney(material.unit_price), active: material.active !== false, statusLabel: 'No aparece en el Excel', detail: 'Puede haber sido eliminado o haber cambiado de SKU en la lista nueva.' });
        }
        return;
      }
      const currentPrice = roundMoney(material.unit_price);
      const filePrice = roundMoney(fileEntry.filePrice);
      const difference = roundMoney(filePrice - currentPrice);
      const percent = currentPrice > 0 ? difference / currentPrice * 100 : null;
      const common = {
        materialId: material.id,
        kind: Math.abs(difference) >= 0.01 ? (difference > 0 ? 'increase' : 'decrease') : 'unchanged',
        sku: material.comparableSku,
        name: material.name,
        currentPrice,
        filePrice,
        difference,
        percent,
        fileDescription: fileEntry.fileDescription,
        rowNumber: fileEntry.rowNumber,
        active: material.active !== false,
        duplicateCount: fileEntry.duplicateCount || 1
      };
      matched.push(common);
      if (common.kind === 'unchanged') unchanged.push({ ...common, statusLabel: 'Sin cambios' });
      else changes.push({ ...common, statusLabel: difference > 0 ? 'Aumento' : 'Disminución' });
    });

    const missingInApp = [];
    canonicalFile.forEach((entry, key) => {
      if (appMap.has(key)) return;
      missingInApp.push({ kind: 'missing-app', sku: entry.sku, name: entry.fileDescription || 'Artículo del archivo', fileDescription: entry.fileDescription, filePrice: roundMoney(entry.filePrice), rowNumber: entry.rowNumber, statusLabel: 'No existe en la app', detail: 'Puede ser un artículo nuevo o un SKU renombrado.' });
    });

    addPossibleSkuChangeSuggestions(missingInFile, missingInApp);
    const allIssues = [...issues, ...noSkuInApp];
    const increases = changes.filter((row) => row.kind === 'increase');
    const decreases = changes.filter((row) => row.kind === 'decrease');
    const allRows = [...changes, ...unchanged, ...missingInFile, ...missingInApp, ...allIssues];
    return { mapping, matched, changes, increases, decreases, unchanged, missingInFile, missingInApp, issues: allIssues, allRows, sourceRows: rows.length };
  }


  function addPossibleSkuChangeSuggestions(missingInFile, missingInApp) {
    const claimed = new Set();
    missingInApp.forEach((fileRow) => {
      let best = null;
      let bestScore = 0;
      missingInFile.forEach((appRow) => {
        if (claimed.has(appRow.materialId)) return;
        const score = priceImportNameSimilarity(fileRow.fileDescription || fileRow.name, appRow.name);
        if (score > bestScore) { bestScore = score; best = appRow; }
      });
      if (!best || bestScore < 0.72) return;
      claimed.add(best.materialId);
      fileRow.detail = `Posible cambio de SKU: el nombre se parece a “${best.name}” (SKU actual ${best.sku}). Revisalo antes de crear o editar el artículo.`;
      best.detail = `Posible cambio de SKU: en el archivo aparece “${fileRow.fileDescription || fileRow.name}” con SKU ${fileRow.sku}. Revisá si corresponde al mismo artículo.`;
      fileRow.possibleMatchSku = best.sku;
      best.possibleMatchSku = fileRow.sku;
    });
  }

  function priceImportNameSimilarity(left, right) {
    const a = normalize(left).replace(/[^a-z0-9]+/g, ' ').trim();
    const b = normalize(right).replace(/[^a-z0-9]+/g, ' ').trim();
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (Math.min(a.length, b.length) >= 7 && (a.includes(b) || b.includes(a))) return 0.88;
    const stop = new Set(['de','del','la','las','el','los','x','por','con','sin','unidad','unidades','paquete','pack']);
    const ta = new Set(a.split(/\s+/).filter((token) => token.length > 1 && !stop.has(token)));
    const tb = new Set(b.split(/\s+/).filter((token) => token.length > 1 && !stop.has(token)));
    if (!ta.size || !tb.size) return 0;
    const intersection = [...ta].filter((token) => tb.has(token)).length;
    const union = new Set([...ta, ...tb]).size;
    return union ? intersection / union : 0;
  }

  function renderPriceImportResults() {
    const comparison = S.priceImportComparison;
    if (!comparison) return;
    E.priceImportKpiMatched.textContent = comparison.matched.length;
    E.priceImportKpiIncreases.textContent = comparison.increases.length;
    E.priceImportKpiDecreases.textContent = comparison.decreases.length;
    E.priceImportKpiUnchanged.textContent = comparison.unchanged.length;
    E.priceImportKpiMissingFile.textContent = comparison.missingInFile.length;
    E.priceImportKpiMissingApp.textContent = comparison.missingInApp.length;
    E.priceImportKpiIssues.textContent = comparison.issues.length;

    const selectedChanges = comparison.changes.filter((row) => S.priceImportSelected.has(row.materialId));
    E.priceImportSummaryAlert.className = `alert ${comparison.changes.length ? 'alert-warning' : 'alert-success'}`;
    E.priceImportSummaryAlert.innerHTML = comparison.changes.length
      ? `<i class="bi bi-exclamation-triangle-fill me-2"></i>Se detectaron <strong>${comparison.changes.length}</strong> cambios de precio: ${comparison.increases.length} aumentos y ${comparison.decreases.length} disminuciones. Hay <strong>${selectedChanges.length}</strong> seleccionados para actualizar.`
      : '<i class="bi bi-check-circle-fill me-2"></i>No se detectaron diferencias de precio entre el archivo y el catálogo.';

    const visible = filteredPriceImportRows();
    E.priceImportResultsBody.innerHTML = visible.map(priceImportRowHtml).join('') || '<tr><td colspan="8"><div class="empty-inline">No hay resultados para el filtro seleccionado.</div></td></tr>';
    E.priceImportResultsCaption.textContent = `${visible.length} resultados visibles · ${comparison.sourceRows} filas analizadas en “${S.priceImportSheetName}”`;
    updatePriceImportSelectionControls(visible);
  }

  function filteredPriceImportRows() {
    const comparison = S.priceImportComparison;
    if (!comparison) return [];
    const filter = S.priceImportFilter;
    let rows;
    if (filter === 'changes') rows = comparison.changes;
    else if (filter === 'increase') rows = comparison.increases;
    else if (filter === 'decrease') rows = comparison.decreases;
    else if (filter === 'unchanged') rows = comparison.unchanged;
    else if (filter === 'missing-file') rows = comparison.missingInFile;
    else if (filter === 'missing-app') rows = comparison.missingInApp;
    else if (filter === 'issues') rows = comparison.issues;
    else rows = comparison.allRows;
    const query = normalize(S.priceImportSearch);
    return rows.filter((row) => !query || normalize(`${row.sku || ''} ${row.name || ''} ${row.fileDescription || ''} ${row.detail || ''}`).includes(query));
  }

  function priceImportRowHtml(row) {
    const canUpdate = row.kind === 'increase' || row.kind === 'decrease';
    const checked = canUpdate && S.priceImportSelected.has(row.materialId);
    const currentPrice = row.currentPrice == null ? '—' : formatCurrency(row.currentPrice);
    const filePrice = row.filePrice == null ? '—' : formatCurrency(row.filePrice);
    const variation = canUpdate
      ? `<span class="price-change-pill is-${row.kind}"><i class="bi ${row.kind === 'increase' ? 'bi-arrow-up-right' : 'bi-arrow-down-right'}"></i>${row.difference > 0 ? '+' : ''}${eh(formatCurrency(row.difference))}${row.percent == null ? '' : ` · ${row.percent > 0 ? '+' : ''}${eh(formatPercent(row.percent))}`}</span>`
      : (row.kind === 'unchanged' ? '<span class="price-change-pill is-unchanged">$ 0 · 0%</span>' : '—');
    const statusClass = canUpdate ? row.kind : row.kind === 'unchanged' ? 'unchanged' : (row.kind === 'issue' ? 'issue' : 'warning');
    const subtitle = row.fileDescription && normalize(row.fileDescription) !== normalize(row.name)
      ? `<small>${eh(row.fileDescription)}</small>`
      : (row.detail ? `<small>${eh(row.detail)}</small>` : '');
    const inactive = row.active === false ? '<span class="badge text-bg-secondary ms-1">Inactivo</span>' : '';
    return `<tr class="price-import-row is-${ea(statusClass)}">
      <td class="price-import-check-col">${canUpdate ? `<input class="form-check-input" type="checkbox" data-price-import-select="${ea(row.materialId)}" ${checked ? 'checked' : ''} aria-label="Seleccionar ${ea(row.sku)}">` : ''}</td>
      <td><span class="sku-chip">${eh(row.sku || 'Sin SKU')}</span>${row.rowNumber ? `<small class="price-import-row-number">Fila ${row.rowNumber}</small>` : ''}</td>
      <td><div class="price-import-item-name">${eh(row.name || 'Sin descripción')}${inactive}</div>${subtitle}</td>
      <td><strong>${eh(currentPrice)}</strong></td>
      <td><strong>${eh(filePrice)}</strong></td>
      <td>${variation}</td>
      <td><span class="price-import-status is-${ea(statusClass)}">${eh(row.statusLabel || 'Revisar')}</span></td>
      <td>${canUpdate ? `<button class="btn btn-sm btn-outline-primary fw-bold" type="button" data-price-import-update="${ea(row.materialId)}">Actualizar</button>` : ''}</td>
    </tr>`;
  }

  function handlePriceImportFilterChange() {
    S.priceImportFilter = E.priceImportResultFilter.value;
    renderPriceImportResults();
  }

  function handlePriceImportSearch() {
    S.priceImportSearch = E.priceImportSearch.value;
    renderPriceImportResults();
  }

  function handlePriceImportResultChange(event) {
    const checkbox = event.target.closest('[data-price-import-select]');
    if (!checkbox) return;
    const id = checkbox.dataset.priceImportSelect;
    if (checkbox.checked) S.priceImportSelected.add(id);
    else S.priceImportSelected.delete(id);
    renderPriceImportResults();
  }

  async function handlePriceImportResultClick(event) {
    const button = event.target.closest('[data-price-import-update]');
    if (!button) return;
    const change = S.priceImportComparison?.changes.find((row) => row.materialId === button.dataset.priceImportUpdate);
    if (!change) return;
    await applyPriceUpdates([change], button);
  }

  function toggleVisiblePriceImportSelections() {
    const visibleChanges = filteredPriceImportRows().filter((row) => row.kind === 'increase' || row.kind === 'decrease');
    const select = E.priceImportSelectAll.checked;
    visibleChanges.forEach((row) => {
      if (select) S.priceImportSelected.add(row.materialId);
      else S.priceImportSelected.delete(row.materialId);
    });
    renderPriceImportResults();
  }

  function updatePriceImportSelectionControls(visibleRows) {
    const visibleChanges = visibleRows.filter((row) => row.kind === 'increase' || row.kind === 'decrease');
    const visibleSelected = visibleChanges.filter((row) => S.priceImportSelected.has(row.materialId)).length;
    E.priceImportSelectAll.disabled = visibleChanges.length === 0;
    E.priceImportSelectAll.checked = visibleChanges.length > 0 && visibleSelected === visibleChanges.length;
    E.priceImportSelectAll.indeterminate = visibleSelected > 0 && visibleSelected < visibleChanges.length;
    const totalSelected = S.priceImportComparison.changes.filter((row) => S.priceImportSelected.has(row.materialId)).length;
    E.priceImportApplyButton.disabled = totalSelected === 0;
    E.priceImportApplyButton.innerHTML = `<i class="bi bi-check2-all me-2"></i>Actualizar seleccionados (${totalSelected})`;
  }

  async function applySelectedPriceUpdates() {
    const selected = S.priceImportComparison?.changes.filter((row) => S.priceImportSelected.has(row.materialId)) || [];
    if (!selected.length) {
      toast('Seleccioná al menos un cambio de precio.', 'error');
      return;
    }
    const increases = selected.filter((row) => row.kind === 'increase').length;
    const decreases = selected.filter((row) => row.kind === 'decrease').length;
    const confirmed = window.confirm(`Se actualizarán ${selected.length} precios (${increases} aumentos y ${decreases} disminuciones). Los pedidos ya creados conservarán sus precios históricos. ¿Continuar?`);
    if (!confirmed) return;
    await applyPriceUpdates(selected, E.priceImportApplyButton);
  }

  async function applyPriceUpdates(changes, button) {
    if (!canManageMasterData()) {
      toast('Solo el administrador puede actualizar precios.', 'error');
      return;
    }
    buttonBusy(button, true, changes.length === 1 ? 'Actualizando...' : 'Actualizando precios...');
    hidePriceImportError();
    try {
      const updates = changes.map((change) => ({
        material_id: change.materialId,
        sku: change.sku,
        expected_old_price: change.currentPrice,
        new_price: change.filePrice
      }));
      const { data, error } = await S.sb.rpc('admin_bulk_update_material_prices', {
        p_updates: updates,
        p_source_file: S.priceImportFileName || null,
        p_source_sheet: S.priceImportSheetName || null
      });
      if (error) throw error;
      const result = typeof data === 'string' ? JSON.parse(data) : (data || {});
      await refreshAdmin(false);
      const mapping = S.priceImportComparison?.mapping;
      if (mapping) {
        S.priceImportComparison = buildPriceImportComparison(mapping);
        S.priceImportSelected = new Set(S.priceImportComparison.changes.map((row) => row.materialId));
        renderPriceImportResults();
      }
      toast(`${number(result.updated_count) || changes.length} precio${changes.length === 1 ? '' : 's'} actualizado${changes.length === 1 ? '' : 's'}.`, 'success');
    } catch (error) {
      console.error(error);
      const message = String(error?.message || '');
      showPriceImportError(message.includes('admin_bulk_update_material_prices') || message.includes('schema cache')
        ? 'Falta instalar la actualización de base de datos. Ejecutá actualizar-importacion-precios-excel.sql en Supabase.'
        : (message || 'No se pudieron actualizar los precios. Volvé a analizar el archivo e intentá nuevamente.'));
    } finally {
      buttonBusy(button, false);
      if (S.priceImportComparison) renderPriceImportResults();
    }
  }


  function setupPwa() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('No se pudo registrar el service worker:', error));
    }
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (standalone && E.installAppButton) E.installAppButton.classList.add('d-none');
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      S.deferredInstallPrompt = event;
      if (E.installAppButton && !standalone) E.installAppButton.classList.remove('d-none');
    });
    window.addEventListener('appinstalled', () => {
      S.deferredInstallPrompt = null;
      if (E.installAppButton) E.installAppButton.classList.add('d-none');
      toast('Pedidos Clean It quedó instalada.', 'success');
    });
  }

  async function installPwa() {
    if (!S.deferredInstallPrompt) {
      toast('Si Chrome no muestra el botón de instalación, abrí el menú del navegador y elegí “Instalar Pedidos Clean It”.', 'error');
      return;
    }
    const prompt = S.deferredInstallPrompt;
    S.deferredInstallPrompt = null;
    await prompt.prompt();
    await prompt.userChoice.catch(() => null);
    if (E.installAppButton) E.installAppButton.classList.add('d-none');
  }

  function openBillingImport() {
    if (!canManageMasterData()) { toast('Solo el administrador puede actualizar la facturación.', 'error'); return; }
    hideBillingImportError();
    if (!window.XLSX) {
      E.billingImportLibraryError.textContent = 'No se pudo cargar el lector de Excel. Revisá la conexión a internet y volvé a abrir la aplicación.';
      E.billingImportLibraryError.classList.remove('d-none');
    } else E.billingImportLibraryError.classList.add('d-none');
    if (!S.billingImportWorkbook) resetBillingImport(false);
    M.billingImport.show();
  }

  function clearBillingImportState() {
    S.billingImportWorkbook = null;
    S.billingImportRows = [];
    S.billingImportFileName = '';
    S.billingImportSheetName = '';
    S.billingImportComparison = null;
    S.billingImportSelected = new Set();
    S.billingImportManualMatches = new Map();
    S.billingImportFilter = 'changes';
    S.billingImportSearch = '';
  }

  function resetBillingImport(clearFile = true) {
    clearBillingImportState();
    if (clearFile && E.billingImportFile) E.billingImportFile.value = '';
    E.billingImportMapping.classList.add('d-none');
    E.billingImportResults.classList.add('d-none');
    E.billingImportAnalyzeButton.classList.add('d-none');
    E.billingImportApplyButton.classList.add('d-none');
    E.billingImportApplyAllButton.classList.add('d-none');
    E.billingImportResetButton.classList.add('d-none');
    E.billingImportResultFilter.value = 'changes';
    E.billingImportSearch.value = '';
    E.billingImportResultsBody.innerHTML = '';
    E.billingImportPreviewHead.innerHTML = '';
    E.billingImportPreviewBody.innerHTML = '';
    E.billingImportSelectAll.checked = false;
    E.billingImportSelectAll.indeterminate = false;
    hideBillingImportError();
  }

  async function handleBillingImportFile() {
    hideBillingImportError();
    const file = E.billingImportFile.files?.[0];
    if (!file) { resetBillingImport(false); return; }
    if (!window.XLSX) { showBillingImportError('No está disponible el lector de Excel. Revisá la conexión y recargá la aplicación.'); return; }
    const extension = String(file.name.split('.').pop() || '').toLowerCase();
    if (!['xlsx','xls','xlsb','csv'].includes(extension)) { showBillingImportError('El archivo debe ser XLSX, XLS, XLSB o CSV.'); E.billingImportFile.value=''; return; }
    if (file.size > 25 * 1024 * 1024) { showBillingImportError('El archivo supera los 25 MB.'); E.billingImportFile.value=''; return; }
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { cellDates: false, cellNF: false, cellText: true });
      if (!workbook?.SheetNames?.length) throw new Error('El archivo no contiene hojas legibles.');
      S.billingImportWorkbook = workbook;
      S.billingImportFileName = file.name;
      S.billingImportComparison = null;
      S.billingImportSelected = new Set();
      S.billingImportManualMatches = new Map();
      E.billingImportSheet.innerHTML = workbook.SheetNames.map((name) => `<option value="${ea(name)}">${eh(name)}</option>`).join('');
      const preferred = workbook.SheetNames.find((name) => normalize(name) === 'prefacturacion') || workbook.SheetNames[0];
      E.billingImportSheet.value = preferred;
      E.billingImportFileSummary.textContent = `${file.name} · ${formatFileSize(file.size)}`;
      loadBillingImportSheet(preferred);
      E.billingImportMapping.classList.remove('d-none');
      E.billingImportResults.classList.add('d-none');
      E.billingImportAnalyzeButton.classList.remove('d-none');
      E.billingImportApplyButton.classList.add('d-none');
      E.billingImportApplyAllButton.classList.add('d-none');
      E.billingImportResetButton.classList.remove('d-none');
    } catch (error) {
      console.error(error);
      resetBillingImport(true);
      showBillingImportError(error.message || 'No se pudo leer el archivo.');
    }
  }

  function handleBillingImportSheetChange() {
    if (S.billingImportWorkbook) loadBillingImportSheet(E.billingImportSheet.value);
  }

  function loadBillingImportSheet(sheetName) {
    const sheet = S.billingImportWorkbook?.Sheets?.[sheetName];
    if (!sheet) { showBillingImportError('No se pudo leer la hoja seleccionada.'); return; }
    S.billingImportSheetName = sheetName;
    S.billingImportRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false });
    const detection = detectBillingImportStructure(S.billingImportRows);
    E.billingImportHeaderRow.max = Math.max(1, Math.min(500, S.billingImportRows.length || 1));
    E.billingImportHeaderRow.value = detection.headerRow + 1;
    populateBillingImportColumns(detection);
    E.billingImportMappingWarning.classList.toggle('d-none', detection.confident);
    E.billingImportMappingWarning.textContent = detection.confident ? '' : 'No se identificaron con seguridad “Nombre” y “Subtotal”. Revisá las columnas antes de analizar.';
    renderBillingImportPreview();
    E.billingImportResults.classList.add('d-none');
    E.billingImportApplyButton.classList.add('d-none');
    E.billingImportApplyAllButton.classList.add('d-none');
  }

  function handleBillingImportHeaderChange() {
    const headerIndex = Math.max(0, Math.min(S.billingImportRows.length - 1, Math.round(number(E.billingImportHeaderRow.value)) - 1));
    const detection = detectBillingColumnsInHeader(S.billingImportRows[headerIndex] || []);
    populateBillingImportColumns({ headerRow: headerIndex, ...detection });
    E.billingImportMappingWarning.classList.toggle('d-none', detection.confident);
    E.billingImportMappingWarning.textContent = detection.confident ? '' : 'Seleccioná manualmente la columna del servicio y la columna Subtotal sin IVA.';
    renderBillingImportPreview();
  }

  function detectBillingImportStructure(rows) {
    let best = { headerRow:0, nameColumn:-1, cuitColumn:-1, subtotalColumn:-1, score:-1, confident:false };
    for (let i=0; i<Math.min(rows.length,40); i+=1) {
      const detected = detectBillingColumnsInHeader(rows[i] || []);
      const score = detected.score + Math.min((rows[i] || []).filter((v)=>String(v||'').trim()).length, 12);
      if (score > best.score) best = { headerRow:i, ...detected, score };
    }
    return best;
  }

  function detectBillingColumnsInHeader(header) {
    let nameColumn=-1, cuitColumn=-1, subtotalColumn=-1, nameScore=0, cuitScore=0, subtotalScore=0;
    header.forEach((value,index)=>{
      const text=normalize(value).replace(/[^a-z0-9]+/g,' ').trim();
      let ns=0, cs=0, ss=0;
      if (text === 'nombre') ns=100;
      else if (['servicio','nombre servicio','servicio nombre','establecimiento'].includes(text)) ns=92;
      else if (text.includes('servicio') || text.includes('nombre')) ns=65;
      if (['cuit','c u i t','cuit cliente','cuit servicio'].includes(text)) cs=120;
      else if (text.includes('cuit')) cs=100;
      else if (text.includes('cuil')) cs=55;
      if (text === 'subtotal') ss=110;
      else if (text === 'subtotal sin iva' || text === 'neto sin iva' || text === 'importe neto') ss=105;
      else if (text.includes('subtotal')) ss=92;
      else if ((text.includes('neto') || text.includes('importe')) && !text.includes('iva') && !text.includes('total')) ss=60;
      if (ns>nameScore) { nameScore=ns; nameColumn=index; }
      if (cs>cuitScore) { cuitScore=cs; cuitColumn=index; }
      if (ss>subtotalScore) { subtotalScore=ss; subtotalColumn=index; }
    });
    const confident = nameColumn>=0 && subtotalColumn>=0 && nameColumn!==subtotalColumn && nameScore>=80 && subtotalScore>=80;
    return { nameColumn, cuitColumn, subtotalColumn, score:nameScore+cuitScore+subtotalScore, confident };
  }

  function populateBillingImportColumns(detection) {
    const header = S.billingImportRows[detection.headerRow] || [];
    const maxCols = Math.max(header.length, ...S.billingImportRows.slice(0,10).map((row)=>row.length), 0);
    const requiredOptions = Array.from({length:maxCols},(_,index)=>{
      const label=String(header[index] ?? '').trim();
      return `<option value="${index}">${columnLetter(index)}${label ? ` · ${eh(label)}` : ''}</option>`;
    }).join('');
    const optionalOptions = `<option value="">No usar CUIT</option>${requiredOptions}`;
    E.billingImportNameColumn.innerHTML = requiredOptions;
    E.billingImportCuitColumn.innerHTML = optionalOptions;
    E.billingImportSubtotalColumn.innerHTML = requiredOptions;
    if (detection.nameColumn>=0) E.billingImportNameColumn.value=String(detection.nameColumn);
    E.billingImportCuitColumn.value=detection.cuitColumn>=0 ? String(detection.cuitColumn) : '';
    if (detection.subtotalColumn>=0) E.billingImportSubtotalColumn.value=String(detection.subtotalColumn);
  }

  function renderBillingImportPreview() {
    if (!S.billingImportRows.length) return;
    const headerIndex=Math.max(0,Math.round(number(E.billingImportHeaderRow.value))-1);
    const nameCol=optionalColumnIndex(E.billingImportNameColumn.value);
    const cuitCol=optionalColumnIndex(E.billingImportCuitColumn.value);
    const subtotalCol=optionalColumnIndex(E.billingImportSubtotalColumn.value);
    const header=S.billingImportRows[headerIndex] || [];
    E.billingImportPreviewHead.innerHTML=`<tr><th>Fila</th><th>${eh(header[nameCol] || 'Servicio')}</th><th>${cuitCol>=0 ? eh(header[cuitCol] || 'CUIT') : 'CUIT'}</th><th>${eh(header[subtotalCol] || 'Subtotal')}</th><th>5% calculado</th><th>7% calculado</th></tr>`;
    const examples=[];
    for (let i=headerIndex+1; i<S.billingImportRows.length && examples.length<6; i+=1) {
      const row=S.billingImportRows[i] || [];
      const name=String(row[nameCol] ?? '').trim();
      if (!name || normalize(name)==='total') continue;
      const cuit=cuitCol>=0 ? normalizeCuit(row[cuitCol]) : '';
      const parsed=parseSpreadsheetPrice(row[subtotalCol]);
      examples.push(`<tr><td>${i+1}</td><td>${eh(name)}</td><td>${cuit ? eh(formatCuit(cuit)) : '<span class="text-secondary">—</span>'}</td><td>${parsed.valid ? eh(formatCurrency(parsed.value)) : '<span class="text-danger">No legible</span>'}</td><td>${parsed.valid ? eh(formatCurrency(parsed.value*0.05)) : '—'}</td><td>${parsed.valid ? eh(formatCurrency(parsed.value*0.07)) : '—'}</td></tr>`);
    }
    E.billingImportPreviewBody.innerHTML=examples.join('') || '<tr><td colspan="6">No hay filas de datos para previsualizar.</td></tr>';
    E.billingImportPreviewCaption.textContent=`${Math.max(0,S.billingImportRows.length-headerIndex-1)} filas debajo del encabezado${cuitCol>=0 ? ' · CUIT habilitado para matching' : ' · matching por nombre/dirección'}`;
  }

  function analyzeBillingImport() {
    hideBillingImportError();
    if (!S.billingImportRows.length) { showBillingImportError('Primero cargá un archivo.'); return; }
    const mapping={
      headerRow:Math.max(0,Math.round(number(E.billingImportHeaderRow.value))-1),
      nameColumn:optionalColumnIndex(E.billingImportNameColumn.value),
      cuitColumn:optionalColumnIndex(E.billingImportCuitColumn.value),
      subtotalColumn:optionalColumnIndex(E.billingImportSubtotalColumn.value)
    };
    if (mapping.nameColumn<0 || mapping.subtotalColumn<0 || mapping.nameColumn===mapping.subtotalColumn) { showBillingImportError('Seleccioná columnas distintas para servicio y Subtotal.'); return; }
    if (mapping.cuitColumn>=0 && [mapping.nameColumn,mapping.subtotalColumn].includes(mapping.cuitColumn)) { showBillingImportError('La columna CUIT debe ser distinta de Servicio y Subtotal.'); return; }
    S.billingImportComparison=buildBillingImportComparison(mapping);
    S.billingImportSelected=new Set(S.billingImportComparison.rows.filter((row)=>row.kind==='change' && row.fileSubtotal>0 && row.canUpdate).map((row)=>row.rowKey));
    S.billingImportFilter='changes';
    S.billingImportSearch='';
    E.billingImportResultFilter.value='changes';
    E.billingImportSearch.value='';
    E.billingImportResults.classList.remove('d-none');
    E.billingImportApplyButton.classList.remove('d-none');
    E.billingImportApplyAllButton.classList.remove('d-none');
    renderBillingImportResults();
  }

  function buildBillingImportComparison(mapping) {
    const excelRows=[];
    for (let i=mapping.headerRow+1; i<S.billingImportRows.length; i+=1) {
      const source=S.billingImportRows[i] || [];
      const excelName=String(source[mapping.nameColumn] ?? '').replace(/\s+/g,' ').trim();
      if (!excelName || normalize(excelName)==='total') continue;
      const excelCuitRaw=mapping.cuitColumn>=0 ? String(source[mapping.cuitColumn] ?? '').trim() : '';
      const excelCuit=normalizeCuit(excelCuitRaw);
      const excelCuitValid=!excelCuitRaw || isCuitFormatValid(excelCuit);
      const subtotalParsed=parseSpreadsheetPrice(source[mapping.subtotalColumn]);
      const rowKey=`${i+1}:${billingServiceKey(excelName)}:${excelCuit || 'sin-cuit'}`;
      excelRows.push({
        rowNumber:i+1,
        rowKey,
        excelName,
        excelCuitRaw,
        excelCuit,
        excelCuitValid,
        subtotalParsed,
        rawCells:[...source],
        headers:[...(S.billingImportRows[mapping.headerRow] || [])]
      });
    }

    const duplicateNames=new Set();
    const nameCounts=new Map();
    excelRows.forEach((row)=>{ const key=billingServiceKey(row.excelName); nameCounts.set(key,(nameCounts.get(key)||0)+1); });
    nameCounts.forEach((count,key)=>{ if (count>1) duplicateNames.add(key); });

    const excelCuitGroups=new Map();
    excelRows.forEach((row)=>{
      if (!row.excelCuit || !row.excelCuitValid) return;
      if (!excelCuitGroups.has(row.excelCuit)) excelCuitGroups.set(row.excelCuit,[]);
      excelCuitGroups.get(row.excelCuit).push(row);
    });
    const duplicateExcelCuits=new Map([...excelCuitGroups].filter(([,items])=>items.length>1));
    const duplicateAppCuits=duplicateServiceCuitGroups();

    const rows=excelRows.map((row)=>buildBillingImportRow(row, {
      duplicateName:duplicateNames.has(billingServiceKey(row.excelName)),
      duplicateExcelCuit:row.excelCuit ? duplicateExcelCuits.get(row.excelCuit) || [] : [],
      duplicateAppCuit:row.excelCuit ? duplicateAppCuits.get(row.excelCuit) || [] : []
    }));

    const byService=new Map();
    rows.forEach((row)=>{ if (row.serviceId) { if (!byService.has(row.serviceId)) byService.set(row.serviceId,[]); byService.get(row.serviceId).push(row); } });
    byService.forEach((items)=>{
      if (items.length>1) items.forEach((row)=>{
        row.kind='review';
        // Una coincidencia duplicada no se aplica en lote automáticamente, pero el
        // administrador puede elegir explícitamente una de las filas y aplicarla
        // desde esta misma pantalla. Así evitamos bloquear casos reales donde un
        // mismo CUIT aparece en más de una línea del Excel.
        row.canUpdate=Boolean(row.serviceId && row.fileSubtotal!=null && Number.isFinite(Number(row.fileSubtotal)) && row.currentBilling!=null);
        row.requiresExplicitSelection=true;
        row.statusLabel='Más de una fila para el mismo servicio';
        row.issue='Hay más de una fila vinculada a este servicio. Elegí la fila correcta y podés actualizar solo esa. “Actualizar todos” la excluye por seguridad.';
      });
    });

    const matchedIds=new Set(rows.filter((r)=>r.serviceId).map((r)=>r.serviceId));
    const missingFile=S.services.filter((service)=>service.active!==false && !matchedIds.has(service.id)).map((service)=>({
      kind:'missing-file', rowKey:`missing:${service.id}`, serviceId:service.id, serviceName:service.name, serviceCuit:normalizeCuit(service.cuit), excelName:'', excelCuit:'', currentBilling:roundMoney(service.monthly_billing), fileSubtotal:null,
      currentFive:roundMoney(number(service.monthly_billing)*0.05), fileFive:null, currentSeven:roundMoney(number(service.monthly_billing)*0.07), fileSeven:null,
      limitPercent:number(service.budget_limit_percent||5), currentLimit:roundMoney(number(service.monthly_billing)*number(service.budget_limit_percent||5)/100), fileLimit:null,
      canUpdate:false, statusLabel:'No aparece en el Excel', searchText:normalize(`${service.name} ${service.cuit||''} ${service.address||''} faltante excel`)
    }));

    const duplicateCuitKeys=new Set([...duplicateAppCuits.keys(),...duplicateExcelCuits.keys()]);
    const summary={
      sourceRows:rows.length,
      unchanged:rows.filter((r)=>r.kind==='unchanged').length,
      changes:rows.filter((r)=>r.kind==='change').length,
      review:rows.filter((r)=>r.kind==='review').length,
      unmatched:rows.filter((r)=>r.kind==='unmatched').length,
      missingFile:missingFile.length,
      duplicateCuits:duplicateCuitKeys.size,
      duplicateAppCuits:duplicateAppCuits.size,
      duplicateExcelCuits:duplicateExcelCuits.size
    };
    return { mapping, rows, missingFile, summary, duplicateAppCuits, duplicateExcelCuits };
  }

  function buildBillingImportRow(sourceRow, flags={}) {
    const { rowNumber,rowKey,excelName,excelCuit,excelCuitRaw,excelCuitValid,subtotalParsed }=sourceRow;
    const manualId=S.billingImportManualMatches.get(rowKey) || '';
    let match=null, suggested=null, matchType='', matchInfo={};
    if (manualId) {
      match=S.services.find((s)=>s.id===manualId) || null;
      matchType='manual';
    } else {
      const found=findBillingServiceMatch(excelName,excelCuit);
      match=found.autoService;
      suggested=found.suggestedService;
      matchType=match ? found.matchType : (found.matchType || '');
      matchInfo=found;
    }

    if (excelCuitRaw && !excelCuitValid && !manualId) {
      return billingIssueRow(sourceRow, match, suggested, 'CUIT no válido', `El CUIT “${excelCuitRaw}” no tiene 11 dígitos. Revisá la fila antes de vincularla.`);
    }
    if (flags.duplicateName && !manualId) {
      return billingIssueRow(sourceRow, match, suggested, 'Nombre duplicado en el Excel', 'Hay más de una fila con el mismo nombre de servicio. Usá el CUIT y la vinculación manual para confirmar cuál corresponde.');
    }
    if (matchInfo.cuitConflict && !manualId) {
      return billingIssueRow(sourceRow, null, suggested, 'CUIT no coincide', `El nombre se parece a un servicio de la app, pero el CUIT del Excel (${formatCuit(excelCuit)}) es distinto del CUIT cargado en ese servicio.`);
    }
    if (matchInfo.duplicateCuitServices?.length && !manualId) {
      const names=matchInfo.duplicateCuitServices.map((service)=>service.name).join(', ');
      return billingIssueRow(sourceRow, null, suggested, 'CUIT compartido · revisar', `El CUIT ${formatCuit(excelCuit)} está cargado en ${matchInfo.duplicateCuitServices.length} servicios: ${names}. Elegí manualmente cuál corresponde a esta fila.`);
    }
    if (!subtotalParsed.valid) return billingIssueRow(sourceRow, match, suggested, 'Subtotal no legible', 'La columna Subtotal no contiene un importe válido.');
    if (!match) {
      return { kind:'unmatched', rowNumber,rowKey,excelName,excelCuit,fileSubtotal:subtotalParsed.value,serviceId:null,serviceName:'',serviceCuit:'',suggestedServiceId:suggested?.id||null,suggestedServiceName:suggested?.name||'',suggestedScore:suggested?.score||0,matchType,canUpdate:false,statusLabel:suggested?'Revisar coincidencia':'Servicio no encontrado',rawCells:sourceRow.rawCells||[],headers:sourceRow.headers||[],searchText:normalize(`${excelName} ${excelCuit} ${(sourceRow.rawCells||[]).join(' ')} ${suggested?.name||''} no encontrado`) };
    }

    const currentBilling=roundMoney(match.monthly_billing);
    const fileSubtotal=roundMoney(subtotalParsed.value);
    const diff=roundMoney(fileSubtotal-currentBilling);
    const unchanged=Math.abs(diff)<0.01;
    const limitPercent=number(match.budget_limit_percent||5);
    const zeroReview=fileSubtotal===0 && currentBilling!==0;
    const serviceCuit=normalizeCuit(match.cuit);
    const cuitMismatch=Boolean(excelCuit && serviceCuit && excelCuit!==serviceCuit);
    const sharedCuitCount=serviceCuit ? (duplicateServiceCuitGroups().get(serviceCuit)?.length || 0) : 0;
    const issueParts=[];
    if (cuitMismatch) issueParts.push(`CUIT Excel ${formatCuit(excelCuit)} ≠ CUIT app ${formatCuit(serviceCuit)}.`);
    if (sharedCuitCount>1) issueParts.push(`El CUIT de la app está compartido por ${sharedCuitCount} servicios.`);
    if (zeroReview) issueParts.push('El Excel informa subtotal $0. Verificá el dato antes de reemplazar una facturación existente.');
    return {
      kind: zeroReview ? 'review' : (unchanged ? 'unchanged' : 'change'), rowNumber,rowKey,excelName,excelCuit,serviceId:match.id,serviceName:match.name,serviceCuit,serviceAddress:match.address||'',matchType,
      fileSubtotal,currentBilling,difference:diff,percent:currentBilling>0 ? (diff/currentBilling)*100 : null,
      currentFive:roundMoney(currentBilling*0.05),fileFive:roundMoney(fileSubtotal*0.05),currentSeven:roundMoney(currentBilling*0.07),fileSeven:roundMoney(fileSubtotal*0.07),
      limitPercent,currentLimit:roundMoney(currentBilling*limitPercent/100),fileLimit:roundMoney(fileSubtotal*limitPercent/100),
      canUpdate:true,statusLabel:zeroReview?'Subtotal $0 · revisar':(unchanged?'Coincide':'Requiere ajuste'),issue:issueParts.join(' '),
      rawCells:sourceRow.rawCells||[],headers:sourceRow.headers||[],
      searchText:normalize(`${excelName} ${excelCuit} ${match.cuit||''} ${(sourceRow.rawCells||[]).join(' ')} ${match.name} ${match.address||''} ${unchanged?'coincide':'ajuste'}`)
    };
  }

  function billingIssueRow(sourceRow, match, suggested, label, issue) {
    return { kind:'review', rowNumber:sourceRow.rowNumber,rowKey:sourceRow.rowKey,excelName:sourceRow.excelName,excelCuit:sourceRow.excelCuit||'',fileSubtotal:sourceRow.subtotalParsed.valid?sourceRow.subtotalParsed.value:null,
      serviceId:match?.id||null,serviceName:match?.name||'',serviceCuit:normalizeCuit(match?.cuit),suggestedServiceId:suggested?.id||null,suggestedServiceName:suggested?.name||'',suggestedScore:suggested?.score||0,canUpdate:false,statusLabel:label,issue,
      rawCells:sourceRow.rawCells||[],headers:sourceRow.headers||[],
      searchText:normalize(`${sourceRow.excelName} ${sourceRow.excelCuit||''} ${(sourceRow.rawCells||[]).join(' ')} ${match?.name||''} ${match?.cuit||''} ${suggested?.name||''} revisar`) };
  }

  function billingServiceKey(value) {
    return normalize(value).replace(/\b(consorcio|cons|de|del|la|las|los|propietarios|propietario|copropietarios|coprop|edificio|calle|finca)\b/g,' ').replace(/\bavenida\b/g,' av ').replace(/\bavda\b/g,' av ').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  }

  function billingTokens(value) { return billingServiceKey(value).split(' ').filter((token)=>token.length>1); }
  function billingNumbers(value) { return (billingServiceKey(value).match(/\b\d{2,5}\b/g) || []); }
  function jaccardScore(a,b) {
    const A=new Set(billingTokens(a)), B=new Set(billingTokens(b));
    if (!A.size || !B.size) return 0;
    let intersection=0; A.forEach((t)=>{ if (B.has(t)) intersection+=1; });
    return intersection/(A.size+B.size-intersection);
  }
  function stringSimilarity(a,b) {
    const x=billingServiceKey(a), y=billingServiceKey(b);
    if (!x || !y) return 0;
    if (x===y) return 1;
    const longer=x.length>=y.length?x:y, shorter=x.length>=y.length?y:x;
    const costs=Array.from({length:shorter.length+1},(_,i)=>i);
    for (let i=1;i<=longer.length;i+=1) {
      let prev=costs[0]; costs[0]=i;
      for (let j=1;j<=shorter.length;j+=1) {
        const temp=costs[j]; costs[j]=Math.min(costs[j]+1,costs[j-1]+1,prev+(longer[i-1]===shorter[j-1]?0:1)); prev=temp;
      }
    }
    return 1-costs[shorter.length]/longer.length;
  }
  function serviceCandidateScore(excelName, service, excelCuit='') {
    const candidates=[service.name,service.address].filter(Boolean);
    let best=0;
    candidates.forEach((candidate)=>{
      let score=Math.max(stringSimilarity(excelName,candidate)*0.65+jaccardScore(excelName,candidate)*0.35, jaccardScore(excelName,candidate));
      const aNums=billingNumbers(excelName), bNums=billingNumbers(candidate);
      if (aNums.length && bNums.length) {
        const overlap=aNums.some((n)=>bNums.includes(n));
        if (overlap) score=Math.min(1,score+0.12); else score*=0.58;
      }
      const serviceCuit=normalizeCuit(service.cuit);
      if (excelCuit && serviceCuit && excelCuit!==serviceCuit) score*=0.28;
      best=Math.max(best,score);
    });
    return best;
  }

  function findBillingServiceMatch(excelName, excelCuit='') {
    const normalizedCuit=normalizeCuit(excelCuit);
    if (isCuitFormatValid(normalizedCuit)) {
      const cuitMatches=S.services.filter((service)=>normalizeCuit(service.cuit)===normalizedCuit);
      if (cuitMatches.length===1) return { autoService:cuitMatches[0],suggestedService:null,matchType:'cuit' };
      if (cuitMatches.length>1) {
        const ranked=cuitMatches.map((service)=>({service,score:serviceCandidateScore(excelName,service,normalizedCuit)})).sort((a,b)=>b.score-a.score);
        const best=ranked[0];
        return { autoService:null,suggestedService:best?{...best.service,score:best.score}:null,matchType:'cuit-duplicate',duplicateCuitServices:cuitMatches };
      }
    }

    const exactKey=billingServiceKey(excelName);
    const exact=S.services.find((service)=>billingServiceKey(service.name)===exactKey || (service.address && billingServiceKey(service.address)===exactKey));
    if (exact) {
      const serviceCuit=normalizeCuit(exact.cuit);
      if (normalizedCuit && serviceCuit && normalizedCuit!==serviceCuit) return { autoService:null,suggestedService:{...exact,score:1},matchType:'cuit-conflict',cuitConflict:true };
      return { autoService:exact,suggestedService:null,matchType:'exact' };
    }

    const ranked=S.services.map((service)=>({service,score:serviceCandidateScore(excelName,service,normalizedCuit)})).sort((a,b)=>b.score-a.score);
    const best=ranked[0], second=ranked[1];
    if (best && best.score>=0.88 && (!second || best.score-second.score>=0.10)) return { autoService:best.service,suggestedService:null,matchType:'auto' };
    if (best && best.score>=0.52) return { autoService:null,suggestedService:{...best.service,score:best.score},matchType:'suggested' };
    return { autoService:null,suggestedService:null,matchType:'' };
  }

  function duplicateServiceCuitGroups() {
    const groups=new Map();
    S.services.forEach((service)=>{
      const cuit=normalizeCuit(service.cuit);
      if (!isCuitFormatValid(cuit)) return;
      if (!groups.has(cuit)) groups.set(cuit,[]);
      groups.get(cuit).push(service);
    });
    return new Map([...groups].filter(([,items])=>items.length>1));
  }

  function filteredBillingImportRows() {
    if (!S.billingImportComparison) return [];
    const all=[...S.billingImportComparison.rows,...S.billingImportComparison.missingFile];
    const filter=S.billingImportFilter || 'changes';
    const q=normalize(S.billingImportSearch||'');
    return all.filter((row)=>{
      const matchesFilter=filter==='all' || (filter==='changes' ? row.kind==='change' : filter==='unchanged' ? row.kind==='unchanged' : filter==='review' ? ['review','unmatched'].includes(row.kind) : filter==='missing-file' ? row.kind==='missing-file' : true);
      return matchesFilter && (!q || (row.searchText||'').includes(q));
    });
  }

  function renderBillingImportResults() {
    const comparison=S.billingImportComparison;
    if (!comparison) return;
    const s=comparison.summary;
    E.billingImportKpiRows.textContent=s.sourceRows;
    E.billingImportKpiUnchanged.textContent=s.unchanged;
    E.billingImportKpiChanges.textContent=s.changes;
    E.billingImportKpiReview.textContent=s.review;
    E.billingImportKpiUnmatched.textContent=s.unmatched;
    E.billingImportKpiMissingFile.textContent=s.missingFile;
    E.billingImportKpiDuplicateCuits.textContent=s.duplicateCuits || 0;
    E.billingImportSummaryAlert.innerHTML=`<strong>${s.changes ? `${s.changes} servicio${s.changes===1?' requiere':'s requieren'} ajuste.` : 'La facturación encontrada coincide en todos los servicios vinculados.'}</strong> El matching prioriza <strong>CUIT único</strong> y luego nombre/dirección. Los valores de 5%, límite operativo y 7% se calculan siempre sobre el <strong>Subtotal sin IVA</strong>.${(s.review+s.unmatched)>0 ? ' En las filas amarillas podés abrir <strong>“Ver fila original del Excel”</strong>, elegir el servicio correcto y, si ya está vinculado, <strong>seleccionar esa fila para aplicar solamente ese ajuste</strong>.' : ''}`;
    renderBillingDuplicateCuitAlert(comparison);
    const visible=filteredBillingImportRows();
    E.billingImportResultsBody.innerHTML=visible.map(renderBillingImportRow).join('') || '<tr><td colspan="9"><div class="empty-inline">No hay resultados para este filtro.</div></td></tr>';
    E.billingImportResultsCaption.textContent=`${visible.length} filas visibles · ${s.sourceRows} servicios leídos del Excel · ${s.missingFile} servicios de la app sin fila vinculada`;
    updateBillingImportSelectionControls(visible);
  }

  function renderBillingDuplicateCuitAlert(comparison) {
    const appGroups=[...(comparison.duplicateAppCuits || new Map()).entries()];
    const excelGroups=[...(comparison.duplicateExcelCuits || new Map()).entries()];
    if (!appGroups.length && !excelGroups.length) {
      E.billingImportDuplicateCuitAlert.classList.add('d-none');
      E.billingImportDuplicateCuitAlert.innerHTML='';
      return;
    }
    const appHtml=appGroups.slice(0,5).map(([cuit,services])=>`<li><strong>${eh(formatCuit(cuit))}</strong> en la app: ${services.map((service)=>eh(service.name)).join(', ')}</li>`).join('');
    const excelHtml=excelGroups.slice(0,5).map(([cuit,rows])=>`<li><strong>${eh(formatCuit(cuit))}</strong> en el Excel: ${rows.map((row)=>eh(row.excelName)).join(', ')}</li>`).join('');
    const extra=(appGroups.length>5 || excelGroups.length>5) ? '<li>Hay más CUIT compartidos. Filtrá “Revisar / no encontrados” para verlos.</li>' : '';
    E.billingImportDuplicateCuitAlert.innerHTML=`<div class="d-flex gap-2"><i class="bi bi-exclamation-triangle-fill"></i><div><strong>Hay CUIT repetidos.</strong> Esto puede ser correcto cuando un mismo titular corresponde a varios consorcios, pero la app no va a elegir a ciegas entre ellos.<ul class="mb-0 mt-2">${appHtml}${excelHtml}${extra}</ul></div></div>`;
    E.billingImportDuplicateCuitAlert.classList.remove('d-none');
  }

  function billingValueChangeHtml(oldValue,newValue) {
    if (newValue==null) return `<strong>${eh(formatCurrency(oldValue))}</strong>`;
    const changed=Math.abs(roundMoney(newValue)-roundMoney(oldValue))>=0.01;
    return `<div class="billing-value-change ${changed?'is-changed':''}"><span>${eh(formatCurrency(oldValue))}</span>${changed?'<i class="bi bi-arrow-right"></i>':''}<strong>${changed?eh(formatCurrency(newValue)):''}</strong></div>`;
  }

  function billingSourcePreview(row) {
    if (!['review','unmatched'].includes(row.kind)) return '';
    const cells=(row.rawCells||[]).map((value,index)=>{
      const text=String(value ?? '').replace(/\s+/g,' ').trim();
      if (!text) return null;
      const header=String((row.headers||[])[index] ?? '').replace(/\s+/g,' ').trim() || `Columna ${columnLetter(index)}`;
      return `<div class="billing-source-field"><span>${eh(header)}</span><strong>${eh(text)}</strong></div>`;
    }).filter(Boolean);
    if (!cells.length) return '';
    return `<details class="billing-source-preview mt-2"><summary><i class="bi bi-file-earmark-spreadsheet me-1"></i>Ver fila ${eh(String(row.rowNumber || ''))} original del Excel</summary><div class="billing-source-grid">${cells.join('')}</div></details>`;
  }

  function billingMatchSelect(row) {
    if (row.kind==='missing-file') return `<div class="billing-match-name"><strong>${eh(row.serviceName)}</strong>${row.serviceCuit?`<span class="cuit-chip mt-1">${eh(formatCuit(row.serviceCuit))}</span>`:''}<small>Sin fila vinculada en el Excel</small></div>`;
    const selected=row.serviceId || '';
    const options=['<option value="">— Vincular manualmente —</option>',...S.services.map((service)=>{
      const cuit=normalizeCuit(service.cuit);
      return `<option value="${ea(service.id)}" ${service.id===selected?'selected':''}>${eh(service.name)}${cuit?` · ${eh(formatCuit(cuit))}`:''}</option>`;
    })].join('');
    const suggestion=row.suggestedServiceName ? `<small class="billing-match-suggestion">Sugerencia: ${eh(row.suggestedServiceName)} (${Math.round(number(row.suggestedScore)*100)}%)</small>` : '';
    const matchText=row.matchType==='manual'?'Vinculación manual':row.matchType==='cuit'?'Coincidencia por CUIT':row.matchType==='exact'?'Coincidencia exacta por nombre':'Coincidencia automática';
    const matchLabel=row.serviceId ? `<small>${matchText}${row.serviceCuit?` · App ${eh(formatCuit(row.serviceCuit))}`:''}</small>` : suggestion;
    const excelCuit=row.excelCuit ? `<span class="cuit-chip mt-1">Excel ${eh(formatCuit(row.excelCuit))}</span>` : '<small>Excel sin CUIT legible</small>';
    return `<div class="billing-match-name"><strong>${eh(row.excelName)}</strong>${excelCuit}${matchLabel}<select class="form-select form-select-sm mt-2" data-billing-import-match="${ea(row.rowKey)}">${options}</select>${billingSourcePreview(row)}</div>`;
  }

  function isBillingSelectableRow(row) {
    return Boolean(row && row.canUpdate && row.serviceId && row.fileSubtotal!=null && Number.isFinite(Number(row.fileSubtotal)) && (row.kind==='change' || row.kind==='review'));
  }

  function renderBillingImportRow(row) {
    if (row.kind==='missing-file') return `<tr class="billing-import-row is-missing"><td></td><td>${billingMatchSelect(row)}</td><td>—</td><td><strong>${eh(formatCurrency(row.currentBilling))}</strong></td><td>${eh(formatCurrency(row.currentFive))}</td><td>${eh(formatCurrency(row.currentLimit))} <small>${eh(formatPercent(row.limitPercent))}</small></td><td>${eh(formatCurrency(row.currentSeven))}</td><td><span class="price-import-status is-warning">No aparece en Excel</span></td><td></td></tr>`;
    const canSelect=isBillingSelectableRow(row);
    const checked=S.billingImportSelected.has(row.rowKey);
    const statusClass=row.kind==='unchanged'?'unchanged':row.kind==='change'?'issue':'warning';
    const explicitHelp=row.requiresExplicitSelection && canSelect ? '<small class="billing-explicit-help"><i class="bi bi-hand-index-thumb me-1"></i>Podés seleccionar esta fila y aplicar solamente este importe.</small>' : '';
    const statusDetail=row.issue ? `<small class="billing-status-detail">${eh(row.issue)}</small>${explicitHelp}` : explicitHelp;
    const fileBilling=row.fileSubtotal==null?'—':formatCurrency(row.fileSubtotal);
    const actionLabel=row.kind==='review' ? 'Usar esta fila' : 'Actualizar';
    return `<tr class="billing-import-row is-${ea(row.kind)}">
      <td class="price-import-check-col">${canSelect?`<input class="form-check-input" type="checkbox" title="Seleccionar esta fila" data-billing-import-select="${ea(row.rowKey)}" ${checked?'checked':''}>`:''}</td>
      <td>${billingMatchSelect(row)}</td>
      <td><strong>${eh(fileBilling)}</strong><small>Base sin IVA</small></td>
      <td>${row.currentBilling==null?'—':billingValueChangeHtml(row.currentBilling,row.fileSubtotal)}</td>
      <td>${row.currentFive==null?'—':billingValueChangeHtml(row.currentFive,row.fileFive)}</td>
      <td>${row.currentLimit==null?'—':`${billingValueChangeHtml(row.currentLimit,row.fileLimit)}<small>${eh(formatPercent(row.limitPercent))} se mantiene</small>`}</td>
      <td>${row.currentSeven==null?'—':billingValueChangeHtml(row.currentSeven,row.fileSeven)}</td>
      <td><span class="price-import-status is-${statusClass}">${eh(row.statusLabel||'Revisar')}</span>${statusDetail}</td>
      <td>${row.canUpdate && row.serviceId && row.kind!=='unchanged'?`<button class="btn btn-sm ${row.kind==='review'?'btn-warning':'btn-outline-primary'} fw-bold" type="button" data-billing-import-update="${ea(row.rowKey)}">${eh(actionLabel)}</button>`:''}</td>
    </tr>`;
  }

  function handleBillingImportResultChange(event) {
    const select=event.target.closest('[data-billing-import-match]');
    if (select) {
      const rowKey=select.dataset.billingImportMatch;
      if (select.value) S.billingImportManualMatches.set(rowKey,select.value); else S.billingImportManualMatches.delete(rowKey);
      const mapping=S.billingImportComparison?.mapping;
      if (mapping) {
        S.billingImportComparison=buildBillingImportComparison(mapping);
        const validKeys=new Set(S.billingImportComparison.rows.filter(isBillingSelectableRow).map((r)=>r.rowKey));
        S.billingImportSelected=new Set([...S.billingImportSelected].filter((key)=>validKeys.has(key)));
        renderBillingImportResults();
      }
      return;
    }
    const checkbox=event.target.closest('[data-billing-import-select]');
    if (!checkbox) return;
    const key=checkbox.dataset.billingImportSelect;
    const row=S.billingImportComparison?.rows.find((item)=>item.rowKey===key);
    if (checkbox.checked) {
      // Si dos filas del Excel apuntan al mismo servicio, solo una puede quedar
      // seleccionada a la vez. La última elección del administrador prevalece.
      if (row?.serviceId) {
        S.billingImportComparison.rows.forEach((other)=>{
          if (other.rowKey!==key && other.serviceId===row.serviceId) S.billingImportSelected.delete(other.rowKey);
        });
      }
      S.billingImportSelected.add(key);
    } else S.billingImportSelected.delete(key);
    renderBillingImportResults();
  }

  async function handleBillingImportResultClick(event) {
    const button=event.target.closest('[data-billing-import-update]');
    if (!button) return;
    const row=S.billingImportComparison?.rows.find((item)=>item.rowKey===button.dataset.billingImportUpdate);
    if (!row || !row.canUpdate || !row.serviceId) return;
    if (row.kind==='review' && !confirm(`Esta fila requiere revisión porque hay otra fila del Excel vinculada al mismo servicio.\n\nSe actualizará SOLO ${row.serviceName} usando el subtotal de esta fila: ${formatCurrency(row.fileSubtotal)}.\n\n¿Confirmás que esta es la fila correcta?`)) return;
    if (row.fileSubtotal===0 && row.currentBilling!==0 && !confirm(`El Excel informa $0 de subtotal para ${row.serviceName}. ¿Querés reemplazar igualmente la facturación actual?`)) return;
    await applyBillingUpdates([row],button);
  }

  function toggleVisibleBillingImportSelections() {
    // “Seleccionar todo” continúa siendo conservador: incluye diferencias seguras.
    // Las filas amarillas/revisión deben ser elegidas expresamente una por una.
    const rows=filteredBillingImportRows().filter((row)=>row.kind==='change'&&row.canUpdate&&row.fileSubtotal>0);
    rows.forEach((row)=>{ if (E.billingImportSelectAll.checked) S.billingImportSelected.add(row.rowKey); else S.billingImportSelected.delete(row.rowKey); });
    renderBillingImportResults();
  }

  function updateBillingImportSelectionControls(visibleRows) {
    const safeVisible=visibleRows.filter((row)=>row.kind==='change'&&row.canUpdate&&row.fileSubtotal>0);
    const selectedVisible=safeVisible.filter((row)=>S.billingImportSelected.has(row.rowKey)).length;
    E.billingImportSelectAll.disabled=safeVisible.length===0;
    E.billingImportSelectAll.checked=safeVisible.length>0 && selectedVisible===safeVisible.length;
    E.billingImportSelectAll.indeterminate=selectedVisible>0 && selectedVisible<safeVisible.length;
    const totalSelected=S.billingImportComparison.rows.filter((row)=>isBillingSelectableRow(row)&&S.billingImportSelected.has(row.rowKey)).length;
    const allChanges=S.billingImportComparison.rows.filter((row)=>row.kind==='change'&&row.canUpdate&&row.fileSubtotal>0).length;
    E.billingImportApplyButton.disabled=totalSelected===0;
    E.billingImportApplyButton.innerHTML=`<i class="bi bi-check2-square me-2"></i>Actualizar seleccionados (${totalSelected})`;
    E.billingImportApplyAllButton.disabled=allChanges===0;
    E.billingImportApplyAllButton.innerHTML=`<i class="bi bi-check2-all me-2"></i>Actualizar todos los ajustes (${allChanges})`;
  }

  async function applySelectedBillingUpdates() {
    const rows=S.billingImportComparison?.rows.filter((row)=>isBillingSelectableRow(row)&&S.billingImportSelected.has(row.rowKey)) || [];
    if (!rows.length) { toast('Seleccioná al menos un ajuste.', 'error'); return; }
    const duplicateTargets=new Map();
    rows.forEach((row)=>{ if (!duplicateTargets.has(row.serviceId)) duplicateTargets.set(row.serviceId,[]); duplicateTargets.get(row.serviceId).push(row); });
    const repeated=[...duplicateTargets.values()].filter((items)=>items.length>1);
    if (repeated.length) { toast('Hay más de una fila seleccionada para el mismo servicio. Dejá una sola por servicio.', 'error'); return; }
    const reviewCount=rows.filter((row)=>row.kind==='review').length;
    const zeroCount=rows.filter((row)=>row.fileSubtotal===0 && row.currentBilling!==0).length;
    const warning=reviewCount ? `\n\n${reviewCount} fila${reviewCount===1?' requiere':'s requieren'} revisión y fueron seleccionadas manualmente.` : '';
    const zeroWarning=zeroCount ? `\n${zeroCount} fila${zeroCount===1?' tiene':'s tienen'} subtotal $0.` : '';
    if (!confirm(`Se actualizará la facturación mensual de ${rows.length} servicio${rows.length===1?'':'s'}. Los porcentajes de límite operativo no cambiarán.${warning}${zeroWarning}\n\n¿Continuar?`)) return;
    await applyBillingUpdates(rows,E.billingImportApplyButton);
  }

  async function applyAllBillingUpdates() {
    const rows=S.billingImportComparison?.rows.filter((row)=>row.kind==='change'&&row.canUpdate&&row.fileSubtotal>0) || [];
    if (!rows.length) { toast('No hay ajustes seguros para aplicar.', 'error'); return; }
    if (!confirm(`Se actualizarán todos los ${rows.length} servicios con diferencias seguras. Las filas a revisar, sin coincidencia o con subtotal $0 quedarán sin cambios. ¿Continuar?`)) return;
    await applyBillingUpdates(rows,E.billingImportApplyAllButton);
  }

  async function applyBillingUpdates(rows,button) {
    if (!canManageMasterData()) { toast('Solo el administrador puede actualizar la facturación.', 'error'); return; }
    buttonBusy(button,true,rows.length===1?'Actualizando...':'Actualizando servicios...');
    hideBillingImportError();
    const failures=[];
    let updated=0;
    try {
      for (const row of rows) {
        const { error }=await S.sb.from('services').update({ monthly_billing:roundMoney(row.fileSubtotal) }).eq('id',row.serviceId);
        if (error) failures.push(`${row.serviceName}: ${error.message}`); else updated+=1;
      }
      await refreshAdmin(false);
      const mapping=S.billingImportComparison?.mapping;
      if (mapping) {
        S.billingImportComparison=buildBillingImportComparison(mapping);
        S.billingImportSelected=new Set(S.billingImportComparison.rows.filter((row)=>row.kind==='change'&&row.canUpdate&&row.fileSubtotal>0).map((row)=>row.rowKey));
        renderBillingImportResults();
      }
      const pendingReferences = ordersNeedingBillingReferenceReview();
      if (failures.length) showBillingImportError(`Se actualizaron ${updated} servicios, pero ${failures.length} fallaron: ${failures.slice(0,3).join(' · ')}`);
      else toast(`${updated} servicio${updated===1?'':'s'} actualizado${updated===1?'':'s'}.${pendingReferences.length ? ` ${pendingReferences.length} pedido${pendingReferences.length===1?'':'s'} abierto${pendingReferences.length===1?'':'s'} debe${pendingReferences.length===1?'':'n'} confirmar la nueva referencia.` : ''}`, 'success');
    } catch (error) {
      console.error(error); showBillingImportError(error.message || 'No se pudo actualizar la facturación.');
    } finally { buttonBusy(button,false); if (S.billingImportComparison) renderBillingImportResults(); }
  }

  function showBillingImportError(message) {
    E.billingImportError.textContent=message;
    E.billingImportError.classList.remove('d-none');
    E.billingImportError.scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  function hideBillingImportError() {
    if (!E.billingImportError) return;
    E.billingImportError.textContent=''; E.billingImportError.classList.add('d-none');
  }

  function optionalColumnIndex(value) {
    if (value === '' || value == null) return -1;
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : -1;
  }

  function spreadsheetSku(value) {
    let sku = String(value ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\u00a0/g, ' ').trim();
    if (/^\d+\.0$/.test(sku)) sku = sku.slice(0, -2);
    return sku.slice(0, 120);
  }

  function skuKey(value) {
    return spreadsheetSku(value).toLocaleUpperCase('es-AR');
  }

  function parseSpreadsheetPrice(value) {
    if (typeof value === 'number') return { valid: Number.isFinite(value) && value >= 0, value: roundMoney(value) };
    let text = String(value ?? '').replace(/\u00a0/g, ' ').trim();
    if (!text) return { valid: false, value: null };
    const negative = /^\s*\(.*\)\s*$/.test(text) || /^\s*-/.test(text);
    text = text.replace(/[^0-9,.-]/g, '').replace(/-/g, '');
    if (!text || !/[0-9]/.test(text)) return { valid: false, value: null };
    const lastComma = text.lastIndexOf(',');
    const lastDot = text.lastIndexOf('.');
    let normalized = text;
    if (lastComma >= 0 && lastDot >= 0) {
      const decimal = lastComma > lastDot ? ',' : '.';
      const thousands = decimal === ',' ? /\./g : /,/g;
      normalized = text.replace(thousands, '').replace(decimal, '.');
    } else if (lastComma >= 0 || lastDot >= 0) {
      const separator = lastComma >= 0 ? ',' : '.';
      const pieces = text.split(separator);
      const decimals = pieces[pieces.length - 1].length;
      if (pieces.length === 2 && decimals > 0 && decimals <= 2) normalized = `${pieces[0]}.${pieces[1]}`;
      else if (pieces.length > 2 && decimals > 0 && decimals <= 2) normalized = `${pieces.slice(0, -1).join('')}.${pieces[pieces.length - 1]}`;
      else normalized = pieces.join('');
    }
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed) || negative || parsed < 0 || parsed > 999999999.99) return { valid: false, value: null };
    return { valid: true, value: roundMoney(parsed) };
  }

  function columnLetter(index) {
    let value = Math.max(0, Math.round(number(index))) + 1;
    let label = '';
    while (value > 0) {
      value -= 1;
      label = String.fromCharCode(65 + (value % 26)) + label;
      value = Math.floor(value / 26);
    }
    return label;
  }

  function formatFileSize(bytes) {
    const size = number(bytes);
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} KB`;
    return `${(size / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
  }

  function showPriceImportError(message) {
    E.priceImportError.textContent = message;
    E.priceImportError.classList.remove('d-none');
    E.priceImportError.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function hidePriceImportError() {
    E.priceImportError.classList.add('d-none');
    E.priceImportError.textContent = '';
  }

  function renderMaterials() {
    if (!canManageMasterData()) return;
    const query = normalize(E.materialsSearch.value);
    const status = E.materialsStatusFilter.value;
    const filtered = S.materials.filter((material) => {
      const matchesQuery = !query || normalize(`${material.name} ${material.sku || ''} ${material.category} ${material.detail || ''}`).includes(query);
      const matchesStatus = status === 'all' || (status === 'active' ? material.active : !material.active);
      return matchesQuery && matchesStatus;
    });

    E.materialsTableBody.innerHTML = filtered.map((material) => `
      <tr>
        <td><div class="table-material"><img class="table-thumb" src="${ea(material.image_url || 'assets/materials/default.svg')}" alt="${ea(material.name)}" onerror="this.src='assets/materials/default.svg'"><div><div class="table-title">${eh(material.name)}</div><div class="table-subtitle">${eh(material.detail || '')}</div></div></div></td>
        <td><span class="sku-chip">${eh(material.sku || 'Sin SKU')}</span></td>
        <td>${eh(material.category)}</td>
        <td>${eh(material.unit)}</td>
        <td><strong>${eh(formatCurrency(material.unit_price))}</strong></td>
        <td>${formatQty(material.suggested_quantity || 1)}</td>
        <td><span class="badge ${material.active ? 'text-bg-success' : 'text-bg-secondary'}">${material.active ? 'Activo' : 'Inactivo'}</span></td>
        <td><div class="action-group"><button class="btn btn-outline-primary" type="button" data-edit-material="${ea(material.id)}"><i class="bi bi-pencil"></i></button><button class="btn btn-outline-secondary" type="button" data-toggle-material="${ea(material.id)}" title="${material.active ? 'Desactivar' : 'Activar'}"><i class="bi ${material.active ? 'bi-pause-circle' : 'bi-play-circle'}"></i></button><button class="btn btn-outline-danger" type="button" data-delete-material="${ea(material.id)}"><i class="bi bi-trash3"></i></button></div></td>
      </tr>`).join('') || '<tr><td colspan="8"><div class="empty-inline">No hay insumos para mostrar.</div></td></tr>';
  }

  function openMaterial(materialId = null) {
    if (!canManageMasterData()) { toast('No tenés permisos para gestionar insumos.', 'error'); return; }
    const material = materialId ? S.materials.find((item) => item.id === materialId) : null;
    E.materialForm.reset();
    E.materialId.value = material?.id || '';
    E.materialCurrentImage.value = material?.image_url || '';
    E.materialModalTitle.textContent = material ? 'Editar insumo' : 'Nuevo insumo';
    E.materialName.value = material?.name || '';
    E.materialSku.value = material?.sku || '';
    E.materialCategory.value = material?.category || '';
    E.materialDetail.value = material?.detail || '';
    E.materialUnit.value = material?.unit || 'unidad';
    E.materialUnitPrice.value = formatMoneyInput(material?.unit_price || 0);
    E.materialSuggestedQuantity.value = formatInputQty(material?.suggested_quantity || 1);
    E.materialSortOrder.value = material?.sort_order ?? 100;
    E.materialActive.checked = material ? material.active !== false : true;
    E.materialImagePreview.src = material?.image_url || 'assets/materials/default.svg';
    E.materialImageFile.value = '';
    M.material.show();
  }

  async function previewMaterialImage() {
    const file = E.materialImageFile.files?.[0];
    if (!file) {
      E.materialImagePreview.src = E.materialCurrentImage.value || 'assets/materials/default.svg';
      return;
    }
    E.materialImagePreview.src = URL.createObjectURL(file);
  }

  async function saveMaterial(event) {
    event.preventDefault();
    if (!canManageMasterData()) { toast('No tenés permisos para guardar insumos.', 'error'); return; }
    buttonBusy(E.saveMaterialButton, true, 'Guardando...');
    try {
      let imageUrl = E.materialCurrentImage.value || 'assets/materials/default.svg';
      const file = E.materialImageFile.files?.[0];
      if (file) imageUrl = await uploadMaterialImage(file);

      const payload = {
        slug: slugify(E.materialName.value),
        name: E.materialName.value.trim(),
        sku: E.materialSku.value.trim() || null,
        category: E.materialCategory.value.trim(),
        detail: E.materialDetail.value.trim() || null,
        unit: E.materialUnit.value.trim() || 'unidad',
        unit_price: clampMoney(E.materialUnitPrice.value),
        suggested_quantity: clampQty(E.materialSuggestedQuantity.value, 0.01),
        sort_order: Math.max(0, Math.round(number(E.materialSortOrder.value))),
        image_url: imageUrl,
        active: E.materialActive.checked
      };

      const id = E.materialId.value;
      const query = id ? S.sb.from('materials').update(payload).eq('id', id) : S.sb.from('materials').insert(payload);
      const { error } = await query;
      if (error) throw error;
      M.material.hide();
      await refreshAdmin(false);
      toast(id ? 'Insumo actualizado.' : 'Insumo creado.', 'success');
    } catch (error) {
      console.error(error);
      const message = String(error.message || '');
      toast(message.includes('idx_materials_sku_unique') || message.includes('duplicate key') ? 'Ese SKU ya está asignado a otro insumo.' : (message || 'No se pudo guardar el insumo.'), 'error');
    } finally {
      buttonBusy(E.saveMaterialButton, false);
    }
  }

  async function uploadMaterialImage(file) {
    if (file.size > 5 * 1024 * 1024) throw new Error('La imagen supera el máximo de 5 MB.');
    const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const { error } = await S.sb.storage.from(cfg.MATERIAL_IMAGE_BUCKET || 'material-images').upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    const { data } = S.sb.storage.from(cfg.MATERIAL_IMAGE_BUCKET || 'material-images').getPublicUrl(path);
    return data.publicUrl;
  }

  async function toggleMaterial(materialId) {
    if (!canManageMasterData()) { toast('No tenés permisos para cambiar insumos.', 'error'); return; }
    const material = S.materials.find((item) => item.id === materialId);
    if (!material) return;
    try {
      const { error } = await S.sb.from('materials').update({ active: !material.active }).eq('id', materialId);
      if (error) throw error;
      await refreshAdmin(false);
      toast(material.active ? 'Insumo desactivado.' : 'Insumo activado.', 'success');
    } catch (error) {
      toast(error.message || 'No se pudo cambiar el estado.', 'error');
    }
  }

  async function deleteMaterial(materialId) {
    if (!canManageMasterData()) { toast('No tenés permisos para eliminar insumos.', 'error'); return; }
    const material = S.materials.find((item) => item.id === materialId);
    if (!material || !confirm(`¿Eliminar ${material.name}? Los pedidos anteriores conservarán el nombre y la imagen registrados.`)) return;
    try {
      const { error } = await S.sb.from('materials').delete().eq('id', materialId);
      if (error) throw error;
      await refreshAdmin(false);
      toast('Insumo eliminado.', 'success');
    } catch (error) {
      toast(error.message || 'No se pudo eliminar el insumo.', 'error');
    }
  }

  function renderServices() {
    if (!canManageMasterData()) return;
    const query = normalize(E.adminServiceSearch.value);
    const duplicateCuits=duplicateServiceCuitGroups();
    renderServiceDuplicateCuitAlert(duplicateCuits);
    const filtered = S.services.filter((service) => !query || normalize(`${service.name} ${service.cuit || ''} ${formatCuit(service.cuit || '')} ${service.zone || ''} ${service.address || ''} ${service.frequency || ''} ${service.supervisor || ''}`).includes(query));
    const activeMaterials = S.materials.filter((material) => material.active !== false);

    E.servicesTableBody.innerHTML = filtered.map((service) => {
      const orderCount = S.orders.filter((order) => order.service_id === service.id).length;
      const hiddenCount = activeMaterials.filter((material) => isMaterialHiddenForService(material.id, service.id)).length;
      const visibleCount = Math.max(0, activeMaterials.length - hiddenCount);
      const limitAmount = number(service.monthly_billing) * number(service.budget_limit_percent || 5) / 100;
      const cuit=normalizeCuit(service.cuit);
      const sharedCount=cuit ? (duplicateCuits.get(cuit)?.length || 0) : 0;
      const cuitHtml=cuit
        ? `<div class="service-cuit-cell"><strong>${eh(formatCuit(cuit))}</strong>${sharedCount>1?`<span class="badge text-bg-warning">Compartido · ${sharedCount}</span>`:''}</div>`
        : '<span class="text-secondary small">Sin CUIT</span>';
      return `<tr>
        <td><div class="table-title">${eh(service.name)}</div><div class="table-subtitle">${eh(service.address || '')}</div></td>
        <td>${cuitHtml}</td>
        <td>${eh(service.zone || '—')}</td>
        <td><strong>${eh(formatCurrency(service.monthly_billing))}</strong></td>
        <td><div class="service-material-count">${eh(formatPercent(service.budget_limit_percent || 5))}</div><div class="table-subtitle">${eh(formatCurrency(limitAmount))}</div></td>
        <td><div class="service-description-preview">${eh(service.frequency || '—')}</div></td>
        <td>${eh(service.supervisor || '—')}</td>
        <td><div class="service-material-count">${visibleCount} de ${activeMaterials.length}</div><div class="table-subtitle">${hiddenCount ? `${hiddenCount} oculto${hiddenCount === 1 ? '' : 's'}` : 'Catálogo completo'}</div></td>
        <td>${orderCount}</td>
        <td><span class="badge ${service.active ? 'text-bg-success' : 'text-bg-secondary'}">${service.active ? 'Activo' : 'Inactivo'}</span></td>
        <td><div class="action-group"><button class="btn btn-outline-primary" type="button" data-configure-service-materials="${ea(service.id)}" title="Configurar insumos"><i class="bi bi-sliders"></i></button><button class="btn btn-outline-primary" type="button" data-edit-service="${ea(service.id)}" title="Editar servicio"><i class="bi bi-pencil"></i></button><button class="btn btn-outline-secondary" type="button" data-toggle-service="${ea(service.id)}" title="${service.active ? 'Desactivar' : 'Activar'}"><i class="bi ${service.active ? 'bi-pause-circle' : 'bi-play-circle'}"></i></button><button class="btn btn-outline-danger" type="button" data-delete-service="${ea(service.id)}" title="Eliminar"><i class="bi bi-trash3"></i></button></div></td>
      </tr>`;
    }).join('') || '<tr><td colspan="11"><div class="empty-inline">No hay servicios para mostrar.</div></td></tr>';
  }

  function renderServiceDuplicateCuitAlert(groups=duplicateServiceCuitGroups()) {
    if (!E.serviceDuplicateCuitAlert) return;
    const entries=[...groups.entries()];
    if (!entries.length) {
      E.serviceDuplicateCuitAlert.classList.add('d-none');
      E.serviceDuplicateCuitAlert.innerHTML='';
      return;
    }
    const list=entries.slice(0,6).map(([cuit,services])=>`<li><strong>${eh(formatCuit(cuit))}</strong>: ${services.map((service)=>eh(service.name)).join(', ')}</li>`).join('');
    const extra=entries.length>6 ? `<li>Y ${entries.length-6} CUIT compartido${entries.length-6===1?'':'s'} más.</li>` : '';
    E.serviceDuplicateCuitAlert.innerHTML=`<div class="d-flex gap-2"><i class="bi bi-exclamation-triangle-fill"></i><div><strong>${entries.length} CUIT ${entries.length===1?'está':'están'} asignado${entries.length===1?'':'s'} a más de un servicio.</strong> Puede ser correcto, pero al importar facturación esos casos requerirán revisión para no matchear el consorcio equivocado.<ul class="mb-0 mt-2">${list}${extra}</ul></div></div>`;
    E.serviceDuplicateCuitAlert.classList.remove('d-none');
  }

  function openServiceMaterials(serviceId) {
    if (!canManageMasterData()) { toast('No tenés permisos para configurar insumos por servicio.', 'error'); return; }
    const service = serviceById(serviceId);
    if (!service) return;
    S.selectedServiceMaterialsId = serviceId;
    S.serviceMaterialsDraftHidden = new Set(
      S.serviceMaterialExclusions
        .filter((item) => item.service_id === serviceId)
        .map((item) => item.material_id)
    );
    E.serviceMaterialsModalTitle.textContent = `Insumos de ${service.name}`;
    E.serviceMaterialsModalSubtitle.textContent = 'Activá o desactivá lo que el operario podrá ver y pedir.';
    E.serviceMaterialsSearch.value = '';
    E.serviceMaterialsFilter.value = 'all';
    renderServiceMaterials();
    M.serviceMaterials.show();
  }

  function renderServiceMaterials() {
    const serviceId = S.selectedServiceMaterialsId;
    if (!serviceId) return;
    const query = normalize(E.serviceMaterialsSearch.value);
    const filter = E.serviceMaterialsFilter.value;
    const allMaterials = [...S.materials].sort(materialSort);
    const filtered = allMaterials.filter((material) => {
      const hidden = S.serviceMaterialsDraftHidden.has(material.id);
      const matchesQuery = !query || normalize(`${material.name} ${material.category} ${material.detail || ''}`).includes(query);
      const matchesFilter = filter === 'all' || (filter === 'visible' ? !hidden : hidden);
      return matchesQuery && matchesFilter;
    });

    const activeMaterials = allMaterials.filter((material) => material.active !== false);
    const hiddenActive = activeMaterials.filter((material) => S.serviceMaterialsDraftHidden.has(material.id)).length;
    E.serviceMaterialsVisibleCount.textContent = `${activeMaterials.length - hiddenActive} visibles`;
    E.serviceMaterialsHiddenCount.textContent = `${hiddenActive} ocultos`;

    E.serviceMaterialsList.innerHTML = filtered.map((material) => {
      const hidden = S.serviceMaterialsDraftHidden.has(material.id);
      return `<label class="service-material-row ${hidden ? 'is-hidden' : ''}">
        <img class="service-material-thumb" src="${ea(material.image_url || 'assets/materials/default.svg')}" alt="${ea(material.name)}" onerror="this.src='assets/materials/default.svg'">
        <span class="service-material-main"><span class="service-material-name">${eh(material.name)}</span><span class="service-material-meta">${eh(material.category || 'General')}${material.detail ? ` · ${eh(material.detail)}` : ''}${material.active === false ? ' · Inactivo globalmente' : ''}</span></span>
        <span class="form-check form-switch service-material-switch"><input class="form-check-input" type="checkbox" data-service-material-toggle="${ea(material.id)}" ${hidden ? '' : 'checked'}><span class="form-check-label">${hidden ? 'Oculto' : 'Visible'}</span></span>
      </label>`;
    }).join('') || '<div class="empty-inline">No hay insumos que coincidan con el filtro.</div>';
  }

  function handleServiceMaterialToggle(event) {
    const input = event.target.closest('[data-service-material-toggle]');
    if (!input) return;
    const materialId = input.dataset.serviceMaterialToggle;
    if (input.checked) S.serviceMaterialsDraftHidden.delete(materialId);
    else S.serviceMaterialsDraftHidden.add(materialId);
    renderServiceMaterials();
  }

  function setAllServiceMaterialsVisible(visible) {
    S.materials.forEach((material) => {
      if (visible) S.serviceMaterialsDraftHidden.delete(material.id);
      else S.serviceMaterialsDraftHidden.add(material.id);
    });
    renderServiceMaterials();
  }

  function sameMaterialIdSet(a, b) {
    if (a.size !== b.size) return false;
    for (const id of a) if (!b.has(id)) return false;
    return true;
  }

  async function fetchPersistedHiddenMaterials(serviceId) {
    // Lectura confiable con permisos de administrador; no depende del RLS de la tabla.
    const { data, error } = await S.sb.rpc('admin_get_service_material_exclusions_v3');
    if (error) throw new Error(`No se pudo verificar configuración en Supabase: ${error.message}. Ejecutá fix-insumos-v3.sql.`);
    if (!Array.isArray(data)) throw new Error('Supabase devolvió una configuración inválida.');
    return data.filter((row) => row.service_id === serviceId);
  }

  async function saveServiceMaterials() {
    if (!canManageMasterData()) { toast('No tenés permisos para guardar esta configuración.', 'error'); return; }
    const serviceId = S.selectedServiceMaterialsId;
    const service = serviceById(serviceId);
    if (!service || S.serviceMaterialsSaving) return;
    const validMaterialIds = new Set(S.materials.map((material) => material.id));
    const desiredIds = new Set([...S.serviceMaterialsDraftHidden].filter((id) => validMaterialIds.has(id)));
    S.serviceMaterialsSaving = true;
    clearTimeout(S.refreshTimer);
    buttonBusy(E.saveServiceMaterialsButton, true, 'Guardando...');
    try {
      const { data, error } = await S.sb.rpc('admin_set_service_hidden_materials_v3', {
        p_service_id: serviceId, p_hidden_material_ids: [...desiredIds]
      });
      if (error) throw new Error(`No se guardó en Supabase: ${error.message}. Comprobá haber ejecutado fix-insumos-v3.sql.`);
      if (!data || data.saved !== true || !sameMaterialIdSet(desiredIds, new Set(data.hidden_material_ids || []))) {
        throw new Error('La función no confirmó los insumos solicitados.');
      }
      const persistedRows = await fetchPersistedHiddenMaterials(serviceId);
      const persistedIds = new Set(persistedRows.map((row) => row.material_id));
      if (!sameMaterialIdSet(desiredIds, persistedIds)) throw new Error('La configuración guardada no coincide con lo solicitado.');
      S.serviceMaterialExclusions = [
        ...S.serviceMaterialExclusions.filter((row) => row.service_id !== serviceId),
        ...persistedRows
      ];
      S.serviceMaterialsDraftHidden = persistedIds;
      renderServices();
      M.serviceMaterials.hide();
      S.selectedServiceMaterialsId = null;
      toast(`Configuración de ${service.name} guardada y verificada.`, 'success');
    } catch (error) {
      console.error('Error configuración de insumos:', error);
      toast(error.message || 'No se pudo guardar la configuración.', 'error');
    } finally {
      S.serviceMaterialsSaving = false;
      buttonBusy(E.saveServiceMaterialsButton, false);
    }
  }

  function openService(serviceId = null) {
    if (!canManageMasterData()) { toast('No tenés permisos para gestionar servicios.', 'error'); return; }
    const service = serviceId ? S.services.find((item) => item.id === serviceId) : null;
    E.serviceForm.reset();
    E.serviceId.value = service?.id || '';
    E.serviceModalTitle.textContent = service ? 'Editar servicio' : 'Nuevo servicio';
    E.serviceName.value = service?.name || '';
    E.serviceCuit.value = service?.cuit ? formatCuit(service.cuit) : '';
    E.serviceAddress.value = service?.address || '';
    E.serviceZone.value = service?.zone || '';
    E.serviceSupervisor.value = service?.supervisor || '';
    E.serviceBilling.value = formatMoneyInput(service?.monthly_billing || 0);
    E.serviceBudgetPercent.value = formatInputQty(service?.budget_limit_percent || 5);
    E.serviceFrequency.value = service?.frequency || '';
    E.serviceDescription.value = service?.description || '';
    E.serviceNotes.value = service?.notes || '';
    E.serviceActive.checked = service ? service.active !== false : true;
    renderServiceBudgetPreview();
    renderServiceCuitWarning();
    M.service.show();
  }

  function renderServiceCuitWarning() {
    if (!E.serviceCuitWarning) return;
    const raw=E.serviceCuit.value.trim();
    const cuit=normalizeCuit(raw);
    const currentId=E.serviceId.value;
    if (!raw) {
      E.serviceCuitWarning.classList.add('d-none');
      E.serviceCuitWarning.querySelector('.alert').innerHTML='';
      return;
    }
    if (!isCuitFormatValid(cuit)) {
      E.serviceCuitWarning.querySelector('.alert').innerHTML='<strong>CUIT incompleto.</strong> Debe tener 11 dígitos. Podés escribirlo con o sin guiones.';
      E.serviceCuitWarning.classList.remove('d-none');
      return;
    }
    const duplicates=S.services.filter((service)=>service.id!==currentId && normalizeCuit(service.cuit)===cuit);
    if (!duplicates.length) {
      E.serviceCuitWarning.classList.add('d-none');
      E.serviceCuitWarning.querySelector('.alert').innerHTML='';
      return;
    }
    E.serviceCuitWarning.querySelector('.alert').innerHTML=`<strong>CUIT compartido.</strong> ${eh(formatCuit(cuit))} ya está cargado en ${duplicates.map((service)=>`<strong>${eh(service.name)}</strong>`).join(', ')}. Se puede guardar igualmente, pero el importador pedirá revisar estos casos.`;
    E.serviceCuitWarning.classList.remove('d-none');
  }

  async function saveService(event) {
    event.preventDefault();
    if (!canManageMasterData()) { toast('No tenés permisos para guardar servicios.', 'error'); return; }
    const budgetPercent = number(E.serviceBudgetPercent.value);
    if (budgetPercent < 5 || budgetPercent > 7) {
      toast('El límite operativo debe estar entre 5% y 7%.', 'error');
      E.serviceBudgetPercent.focus();
      return;
    }
    const rawCuit=E.serviceCuit.value.trim();
    const cuit=normalizeCuit(rawCuit);
    if (rawCuit && !isCuitFormatValid(cuit)) {
      toast('El CUIT debe tener 11 dígitos.', 'error');
      E.serviceCuit.focus();
      return;
    }
    const id = E.serviceId.value;
    const duplicateCuitServices=cuit ? S.services.filter((service)=>service.id!==id && normalizeCuit(service.cuit)===cuit) : [];
    if (duplicateCuitServices.length && !confirm(`El CUIT ${formatCuit(cuit)} ya está cargado en ${duplicateCuitServices.map((service)=>service.name).join(', ')}. Puede ser correcto si son consorcios distintos. ¿Querés guardarlo igualmente?`)) return;
    buttonBusy(E.saveServiceButton, true, 'Guardando...');
    try {
      const payload = {
        name: E.serviceName.value.trim(),
        cuit: cuit || null,
        address: E.serviceAddress.value.trim() || null,
        zone: E.serviceZone.value.trim() || null,
        supervisor: E.serviceSupervisor.value.trim() || null,
        monthly_billing: clampMoney(E.serviceBilling.value),
        budget_limit_percent: Math.round(budgetPercent * 100) / 100,
        frequency: E.serviceFrequency.value.trim() || null,
        description: E.serviceDescription.value.trim() || null,
        notes: E.serviceNotes.value.trim() || null,
        active: E.serviceActive.checked
      };
      const query = id ? S.sb.from('services').update(payload).eq('id', id) : S.sb.from('services').insert(payload);
      const { error } = await query;
      if (error) throw error;
      M.service.hide();
      await refreshAdmin(false);
      toast(id ? 'Servicio actualizado.' : 'Servicio creado.', 'success');
    } catch (error) {
      console.error(error);
      const message=String(error?.message || '');
      const missingColumn = message.includes('column') || message.includes('schema cache');
      toast((message.includes('frequency') && missingColumn)
        ? 'Falta instalar la frecuencia en la base. Ejecutá actualizar-frecuencia-servicios.sql en Supabase.'
        : ((message.includes('cuit') && missingColumn)
          ? 'Falta instalar el CUIT en la base.'
          : (message || 'No se pudo guardar el servicio.')), 'error');
    } finally {
      buttonBusy(E.saveServiceButton, false);
    }
  }

  async function toggleService(serviceId) {
    if (!canManageMasterData()) { toast('No tenés permisos para cambiar servicios.', 'error'); return; }
    const service = S.services.find((item) => item.id === serviceId);
    if (!service) return;
    try {
      const { error } = await S.sb.from('services').update({ active: !service.active }).eq('id', serviceId);
      if (error) throw error;
      await refreshAdmin(false);
      toast(service.active ? 'Servicio desactivado.' : 'Servicio activado.', 'success');
    } catch (error) {
      toast(error.message || 'No se pudo cambiar el estado.', 'error');
    }
  }

  async function deleteService(serviceId) {
    if (!canManageMasterData()) { toast('No tenés permisos para eliminar servicios.', 'error'); return; }
    const service = S.services.find((item) => item.id === serviceId);
    if (!service || !confirm(`¿Eliminar ${service.name}? Solo será posible si no tiene pedidos asociados.`)) return;
    try {
      const { error } = await S.sb.from('services').delete().eq('id', serviceId);
      if (error) throw error;
      await refreshAdmin(false);
      toast('Servicio eliminado.', 'success');
    } catch (error) {
      toast('No se puede eliminar porque tiene pedidos o usuarios asociados. Desactivalo en su lugar.', 'error');
    }
  }

  function renderUsers() {
    if (!canManageUsers()) return;
    E.usersTableBody.innerHTML = S.profiles.map((profile) => {
      const service = serviceById(profile.service_id);
      return `<tr><td><div class="table-title">${eh(profile.full_name || 'Sin nombre')}</div></td><td>${eh(profile.email || '—')}</td><td><span class="badge ${profile.role === 'admin' ? 'text-bg-primary' : (profile.role === 'supplier' ? 'text-bg-info' : 'text-bg-secondary')}">${eh(ROLE_LABELS[profile.role] || profile.role)}</span></td><td>${eh(service?.name || 'Sin asignar')}</td><td><div class="action-group"><button class="btn btn-outline-primary" type="button" data-edit-user="${ea(profile.id)}"><i class="bi bi-pencil"></i></button></div></td></tr>`;
    }).join('') || '<tr><td colspan="5"><div class="empty-inline">No hay usuarios.</div></td></tr>';
  }

  function openUser(userId) {
    if (!canManageUsers()) { toast('No tenés permisos para gestionar usuarios.', 'error'); return; }
    const profile = S.profiles.find((item) => item.id === userId);
    if (!profile) return;
    E.userId.value = profile.id;
    E.userName.value = profile.full_name || '';
    E.userRole.value = profile.role;
    E.userService.value = profile.service_id || '';
    M.user.show();
  }

  async function saveUser(event) {
    event.preventDefault();
    if (!canManageUsers()) { toast('No tenés permisos para modificar usuarios.', 'error'); return; }
    try {
      const payload = {
        full_name: E.userName.value.trim() || null,
        role: E.userRole.value,
        service_id: E.userService.value || null
      };
      const { error } = await S.sb.from('profiles').update(payload).eq('id', E.userId.value);
      if (error) throw error;
      M.user.hide();
      await refreshAdmin(false);
      toast('Usuario actualizado.', 'success');
    } catch (error) {
      toast(error.message || 'No se pudo actualizar el usuario.', 'error');
    }
  }


  function initializeConsumptionPeriodControls() {
    if (!E.consumptionPeriodMode) return;
    E.consumptionPeriodMode.value = 'month';
    const today = new Date();
    E.consumptionRangeEnd.value = dateInputValue(today);
    E.consumptionRangeStart.value = dateInputValue(new Date(today.getFullYear(), today.getMonth() - 2, 1));
    updateConsumptionPeriodControls();
  }

  function dateInputValue(value) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function getConsumptionMode() {
    return E.consumptionPeriodMode?.value === 'range' ? 'range' : 'month';
  }

  function updateConsumptionPeriodControls() {
    const range = getConsumptionMode() === 'range';
    E.consumptionMonthWrap?.classList.toggle('d-none', range);
    E.consumptionRangeWrap?.classList.toggle('d-none', !range);
    E.consumptionRangeQuickButtons?.classList.toggle('d-none', !range);
    S.consumptionMode = range ? 'range' : 'month';
  }

  function handleConsumptionPeriodModeChange() {
    updateConsumptionPeriodControls();
    S.consumptionLoadedKey = '';
    loadConsumptionReport(true);
  }

  function handleConsumptionQuickRange(event) {
    const button = event.target.closest('[data-consumption-quick-months]');
    if (!button) return;
    const months = Math.max(1, number(button.dataset.consumptionQuickMonths));
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth() - months + 1, 1);
    E.consumptionRangeStart.value = dateInputValue(start);
    E.consumptionRangeEnd.value = dateInputValue(end);
    E.consumptionRangeQuickButtons.querySelectorAll('button').forEach((node)=>node.classList.toggle('active', node===button));
    loadConsumptionReport(true);
  }

  function consumptionRangeValues() {
    const start = E.consumptionRangeStart.value;
    const end = E.consumptionRangeEnd.value;
    if (!start || !end) throw new Error('Seleccioná la fecha desde y hasta para analizar el rango.');
    if (start > end) throw new Error('La fecha inicial no puede ser posterior a la fecha final.');
    return { start, end };
  }

  function consumptionPeriodLabel() {
    if (getConsumptionMode() === 'month') return monthLabel(E.consumptionMonth.value || monthInputValue(new Date()));
    const {start,end}=consumptionRangeValues();
    const fmt=new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'short',year:'numeric'});
    return `${fmt.format(new Date(`${start}T12:00:00`))} al ${fmt.format(new Date(`${end}T12:00:00`))}`;
  }

  function consumptionRangeMonthKeys() {
    const {start,end}=consumptionRangeValues();
    const a=new Date(`${start}T12:00:00`); const b=new Date(`${end}T12:00:00`);
    const keys=[]; let d=new Date(a.getFullYear(),a.getMonth(),15); const last=new Date(b.getFullYear(),b.getMonth(),15);
    while(d<=last){keys.push(monthInputValue(d));d=new Date(d.getFullYear(),d.getMonth()+1,15);if(keys.length>240)break;}
    return keys;
  }

  function monthEndDate(month) {
    const [year,mon]=String(month).split('-').map(Number);const d=new Date(year,mon,0);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function consumptionOverviewMap() {
    const map=new Map();(S.consumptionOverviewRows||[]).forEach((r)=>map.set(String(r.consumption_month||'').slice(0,7),{amount:number(r.amount),orders:number(r.orders),products:number(r.products),services:number(r.services)}));return map;
  }

  function consumptionTrendMetricConfig() {
    const metric=E.consumptionTrendMetric?.value||'amount';
    if(metric==='orders')return{field:'orders',label:'Pedidos entregados',format:(v)=>`${formatQty(v)} ped.`};
    if(metric==='products')return{field:'products',label:'Insumos distintos',format:(v)=>formatQty(v)};
    return{field:'amount',label:'Gasto confirmado',format:(v)=>compactCurrency(v)};
  }

  async function loadConsumptionReport(force = false) {
    if (!isFullAdmin() || S.mode !== 'admin') return;
    const mode = getConsumptionMode();
    const serviceId = E.consumptionServiceFilter.value || null;
    let key='';
    if (mode === 'month') {
      const month = E.consumptionMonth.value || monthInputValue(new Date());
      E.consumptionMonth.value = month;
      key = `month|${month}|${serviceId || 'all'}`;
    } else {
      let range;
      try { range=consumptionRangeValues(); }
      catch(error){E.consumptionError.textContent=error.message;E.consumptionError.classList.remove('d-none');return;}
      key = `range|${range.start}|${range.end}|${serviceId || 'all'}`;
    }
    if (!force && S.consumptionLoadedKey === key) { renderConsumption(); return; }
    if (S.consumptionLoading) return;

    S.consumptionLoading = true;
    E.consumptionError.classList.add('d-none'); E.consumptionError.textContent='';
    buttonBusy(E.refreshConsumptionButton, true, 'Actualizando...'); renderConsumptionLoading();
    try {
      if (mode === 'month') {
        const month=E.consumptionMonth.value;
        const parameters={p_month:`${month}-01`,p_service_id:serviceId};
        const [servicesResult,productsResult]=await Promise.all([
          S.sb.rpc('admin_consumption_service_summary',parameters),
          S.sb.rpc('admin_consumption_report',parameters)
        ]);
        if(servicesResult.error)throw servicesResult.error;if(productsResult.error)throw productsResult.error;
        S.consumptionServiceRows=servicesResult.data||[];S.consumptionRows=productsResult.data||[];
        const overviewFrom=previousMonthKeys(month,12)[0];
        const [analyticsResult,overviewResult]=await Promise.all([
          S.sb.rpc('admin_consumption_analytics',{p_until_month:`${month}-01`,p_months:12,p_service_id:serviceId}),
          S.sb.rpc('admin_consumption_overview',{p_from_date:`${overviewFrom}-01`,p_to_date:monthEndDate(month),p_service_id:serviceId})
        ]);
        if(analyticsResult.error){console.warn('Analítica avanzada:',analyticsResult.error);S.consumptionAnalyticsRows=[];const detail=String(analyticsResult.error.message||analyticsResult.error.details||'Error desconocido');E.consumptionAnalyticsNotice.textContent=`No se pudo cargar la analítica avanzada: ${detail}`;E.consumptionAnalyticsNotice.classList.remove('d-none');}
        else{S.consumptionAnalyticsRows=analyticsResult.data||[];E.consumptionAnalyticsNotice.classList.add('d-none');}
        if(overviewResult.error){console.warn('Overview consumos:',overviewResult.error);S.consumptionOverviewRows=[];}else S.consumptionOverviewRows=overviewResult.data||[];
      } else {
        const {start,end}=consumptionRangeValues();
        const rangeResult=await S.sb.rpc('admin_consumption_range_bundle',{p_from_date:start,p_to_date:end,p_service_id:serviceId});
        if(rangeResult.error)throw rangeResult.error;
        const payload=rangeResult.data||{};
        S.consumptionRangeServiceRows=Array.isArray(payload.services)?payload.services:[];
        S.consumptionRangeRows=Array.isArray(payload.products)?payload.products:[];
        S.consumptionRangeMonthlyRows=Array.isArray(payload.monthly)?payload.monthly:[];
        S.consumptionAnalyticsRows=S.consumptionRangeMonthlyRows;
        const overviewResult=await S.sb.rpc('admin_consumption_overview',{p_from_date:start,p_to_date:end,p_service_id:serviceId});
        if(overviewResult.error){console.warn('Overview consumos:',overviewResult.error);S.consumptionOverviewRows=[];}else S.consumptionOverviewRows=overviewResult.data||[];
        E.consumptionAnalyticsNotice.classList.add('d-none');
      }
      S.consumptionLoadedKey=key;
      syncConsumptionStudioServiceOptions();
      if (!S.consumptionStudioLoadedKey && !S.consumptionStudioLoading) loadConsumptionAnalyticsStudio(false);
    } catch (error) {
      console.error(error);S.consumptionServiceRows=[];S.consumptionRows=[];S.consumptionAnalyticsRows=[];S.consumptionRangeRows=[];S.consumptionRangeServiceRows=[];S.consumptionRangeMonthlyRows=[];S.consumptionOverviewRows=[];S.consumptionLoadedKey='';
      E.consumptionError.textContent=consumptionErrorMessage(error);E.consumptionError.classList.remove('d-none');
    } finally {S.consumptionLoading=false;buttonBusy(E.refreshConsumptionButton,false);renderConsumption();}
  }

  function renderConsumptionLoading() {
    E.consumptionServiceTableBody.innerHTML='<tr class="consumption-loading-row"><td colspan="10"><span class="spinner-border spinner-border-sm me-2"></span>Calculando consumo por servicio...</td></tr>';
    E.consumptionProductsTableBody.innerHTML='<tr class="consumption-loading-row"><td colspan="9"><span class="spinner-border spinner-border-sm me-2"></span>Consolidando productos e histórico...</td></tr>';
  }

  function renderConsumption() {
    if (!E.adminConsumption || S.tab !== 'consumption' || S.consumptionLoading) return;
    if (getConsumptionMode()==='range') { renderConsumptionRange(); return; }
    renderConsumptionMonth();
  }

  function renderConsumptionMonth() {
    const month=E.consumptionMonth.value||monthInputValue(new Date());const selectedServiceId=E.consumptionServiceFilter.value||'';const monthText=monthLabel(month);const productRows=filteredConsumptionRows();
    const visibleServiceRows=S.consumptionServiceRows.filter((row)=>selectedServiceId?row.service_id===selectedServiceId:number(row.historical_orders)>0||number(row.month_orders)>0);
    const activeServices=visibleServiceRows.filter((row)=>number(row.month_orders)>0);const currentProducts=aggregateConsumptionProducts(S.consumptionRows.filter((row)=>(!selectedServiceId||row.service_id===selectedServiceId)&&number(row.month_quantity)>0),'month');const deliveredOrders=activeServices.reduce((sum,row)=>sum+number(row.month_orders),0);const monthAmount=activeServices.reduce((sum,row)=>sum+number(row.month_amount),0);
    E.consumptionKpiServices.textContent=String(activeServices.length);E.consumptionKpiProducts.textContent=String(currentProducts.length);E.consumptionKpiOrders.textContent=formatQty(deliveredOrders);E.consumptionKpiAmount.textContent=formatCurrency(monthAmount);E.consumptionKpiServicesFoot.textContent=`Consumo confirmado en ${monthText}`;
    setConsumptionLabels(false);renderConsumptionIntelligence(month,selectedServiceId);E.consumptionServiceCount.textContent=`${visibleServiceRows.length} ${visibleServiceRows.length===1?'servicio':'servicios'}`;E.consumptionProductCount.textContent=`${productRows.length} ${productRows.length===1?'registro':'registros'}`;E.consumptionResultsCaption.textContent=`Cantidades de ${monthText}, promedio de los tres meses anteriores e histórico acumulado.`;
    E.consumptionServiceTableBody.innerHTML=visibleServiceRows.map((row)=>{const signal=consumptionSignal(row.month_amount,row.avg_previous_3_amount,row.previous_3_months_with_activity);const variation=consumptionVariation(row.month_amount,row.avg_previous_3_amount,row.previous_3_months_with_activity);const meter=consumptionMeter(row.month_amount,row.avg_previous_3_amount,signal);return `<tr><td><div class="consumption-service-name">${eh(row.service_name)}</div><span class="consumption-subvalue">${row.last_consumption_at?`Último consumo: ${eh(dtf.format(new Date(row.last_consumption_at)))}`:'Sin entregas registradas'}</span></td><td><span class="consumption-value">${formatQty(row.month_orders)}</span></td><td><span class="consumption-value">${formatQty(row.month_products)}</span></td><td><span class="consumption-value">${eh(formatCurrency(row.month_amount))}</span>${meter}</td><td><span class="consumption-value">${eh(formatCurrency(row.previous_month_amount))}</span></td><td><span class="consumption-value">${eh(formatCurrency(row.avg_previous_3_amount))}</span><span class="consumption-subvalue">Incluye meses sin consumo</span></td><td>${consumptionVariationBadge(variation)}</td><td><span class="consumption-value">${eh(formatCurrency(row.historical_amount))}</span><span class="consumption-subvalue">${formatQty(row.historical_orders)} pedidos entregados</span></td><td>${consumptionSignalBadge(signal)}</td><td>${serviceHistoryButton(row.service_id)}</td></tr>`;}).join('')||'<tr><td colspan="10"><div class="consumption-empty">No hay pedidos entregados para construir un resumen de consumo.</div></td></tr>';
    E.consumptionProductsTableBody.innerHTML=productRows.map((row)=>{const signal=consumptionSignal(row.month_quantity,row.avg_previous_3_quantity,row.previous_3_months_with_activity);const variation=consumptionVariation(row.month_quantity,row.avg_previous_3_quantity,row.previous_3_months_with_activity);const meter=consumptionMeter(row.month_quantity,row.avg_previous_3_quantity,signal);const sku=row.item_sku?`SKU ${row.item_sku} · `:'';return `<tr><td class="consumption-product-cell"><strong>${eh(row.item_name)}</strong><small>${eh(row.service_name)} · ${eh(sku)}${eh(row.unit||'unidad')}</small></td><td><span class="consumption-value">${formatQty(row.month_quantity)} ${eh(row.unit||'unidad')}</span><span class="consumption-subvalue">${formatQty(row.month_orders)} pedidos</span>${meter}</td><td><span class="consumption-value">${formatQty(row.previous_month_quantity)} ${eh(row.unit||'unidad')}</span></td><td><span class="consumption-value">${formatQty(row.avg_previous_3_quantity)} ${eh(row.unit||'unidad')}</span><span class="consumption-subvalue">Promedio calendario</span></td><td>${consumptionVariationBadge(variation)}</td><td><span class="consumption-value">${formatQty(row.historical_quantity)} ${eh(row.unit||'unidad')}</span><span class="consumption-subvalue">${formatQty(row.historical_orders)} pedidos · ${eh(formatCurrency(row.historical_amount))}</span></td><td><span class="consumption-value">${eh(formatCurrency(row.month_amount))}</span></td><td>${consumptionSignalBadge(signal)}</td><td><button class="btn btn-outline-primary btn-sm consumption-history-button" type="button" data-consumption-service="${ea(row.service_id)}" data-consumption-history="${ea(row.material_key)}"><i class="bi bi-bar-chart-line me-1"></i>Histórico</button></td></tr>`;}).join('')||'<tr><td colspan="9"><div class="consumption-empty">No hay consumos que coincidan con los filtros. Los pedidos deben estar marcados como Entregados.</div></td></tr>';
    renderConsumptionFullRankings();
  }

  function setConsumptionLabels(range) {
    E.consumptionInsightTotalLabel.textContent=range?'Gasto del período':'Gasto del mes';
    E.consumptionInsightComparisonLabel.textContent=range?'Promedio mensual':'Vs. promedio 3 meses';
    E.consumptionTrendTitle.textContent=range?'Evolución dentro del rango':'Evolución de 12 meses';
    E.consumptionTrendDescription.textContent=range?'Gasto mes a mes dentro del período seleccionado.':'Valor mensual confirmado para detectar tendencia y estacionalidad.';
    E.consumptionTopServicesDescription.textContent=range?'Ranking acumulado del rango seleccionado.':'Ranking del mes seleccionado.';
    E.consumptionRecurringBadge.textContent=range?'Rango seleccionado':'Últimos 6 meses';
    const headers=E.consumptionServiceTable.querySelectorAll('thead th');
    const names=range?['Servicio','Pedidos','Insumos','Gasto período','Primer mes','Promedio mensual','Inicio → fin','Meses activos','Señal',''] : ['Servicio','Pedidos','Insumos','Mes','Mes anterior','Promedio 3 meses','Variación','Histórico','Señal',''];
    headers.forEach((th,i)=>{if(names[i]!==undefined)th.textContent=names[i];});
    const pheaders=E.consumptionProductsTable.querySelectorAll('thead th');
    const pnames=range?['Servicio e insumo','Cantidad período','Primer mes','Promedio mensual','Inicio → fin','Meses activos','Valor período','Señal',''] : ['Servicio e insumo','Mes seleccionado','Mes anterior','Promedio 3 meses','Variación','Histórico','Valor del mes','Señal',''];
    pheaders.forEach((th,i)=>{if(pnames[i]!==undefined)th.textContent=pnames[i];});
  }

  function rangeMonthlyMap() {
    const map=new Map();
    S.consumptionRangeMonthlyRows.forEach((row)=>{const key=`${row.service_id}|${row.material_key}`;if(!map.has(key))map.set(key,new Map());map.get(key).set(String(row.consumption_month).slice(0,7),row);});
    return map;
  }

  function rangeServiceMonthlyMap() {
    const map=new Map();S.consumptionRangeMonthlyRows.forEach((row)=>{const month=String(row.consumption_month).slice(0,7);if(!map.has(row.service_id))map.set(row.service_id,new Map());const m=map.get(row.service_id);m.set(month,number(m.get(month))+number(row.amount));});return map;
  }

  function rangeStats(monthMap, keys, field='amount') {
    const values=keys.map((key)=>number(monthMap?.get(key)?.[field] ?? monthMap?.get(key)));
    const active=values.filter((v)=>v>0);const first=values[0]||0;const last=values[values.length-1]||0;const avg=values.length?values.reduce((a,b)=>a+b,0)/values.length:0;const variation=first>0?(last-first)/first*100:null;
    return {values,activeMonths:active.length,first,last,avg,variation,max:Math.max(0,...values)};
  }

  function renderConsumptionRange() {
    const period=consumptionPeriodLabel();const keys=consumptionRangeMonthKeys();const selectedServiceId=E.consumptionServiceFilter.value||'';const serviceMonthly=rangeServiceMonthlyMap();const productMonthly=rangeMonthlyMap();const query=normalize(E.consumptionSearch?.value);
    const services=S.consumptionRangeServiceRows.filter((row)=>!selectedServiceId||row.service_id===selectedServiceId);
    const products=S.consumptionRangeRows.filter((row)=>(!selectedServiceId||row.service_id===selectedServiceId)&&(!query||normalize(`${row.item_name} ${row.item_sku||''} ${row.service_name} ${row.unit||''}`).includes(query)));
    const totalAmount=services.reduce((sum,row)=>sum+number(row.range_amount),0);const totalOrders=services.reduce((sum,row)=>sum+number(row.range_orders),0);
    E.consumptionKpiServices.textContent=String(services.filter((r)=>number(r.range_orders)>0).length);E.consumptionKpiProducts.textContent=String(aggregateConsumptionProducts(products.filter((r)=>number(r.range_quantity)>0),'range').length);E.consumptionKpiOrders.textContent=formatQty(totalOrders);E.consumptionKpiAmount.textContent=formatCurrency(totalAmount);E.consumptionKpiServicesFoot.textContent=`Consumo confirmado · ${period}`;
    setConsumptionLabels(true);renderConsumptionRangeIntelligence(keys,services,products,serviceMonthly,productMonthly,totalAmount,selectedServiceId);
    E.consumptionServiceCount.textContent=`${services.length} ${services.length===1?'servicio':'servicios'}`;E.consumptionProductCount.textContent=`${products.length} ${products.length===1?'registro':'registros'}`;E.consumptionResultsCaption.textContent=`Consumo acumulado · ${period}. Los meses inicial/final pueden ser parciales según las fechas elegidas.`;
    E.consumptionServiceTableBody.innerHTML=services.map((row)=>{const stats=rangeStats(serviceMonthly.get(row.service_id),keys);const signal=stats.variation!=null&&stats.variation>30?'high':(stats.variation!=null&&stats.variation<-30?'low':'normal');return `<tr><td><div class="consumption-service-name">${eh(row.service_name)}</div><span class="consumption-subvalue">${row.last_consumption_at?`Último consumo: ${eh(dtf.format(new Date(row.last_consumption_at)))}`:'Sin entregas registradas'}</span></td><td><span class="consumption-value">${formatQty(row.range_orders)}</span></td><td><span class="consumption-value">${formatQty(row.range_products)}</span></td><td><span class="consumption-value">${eh(formatCurrency(row.range_amount))}</span></td><td><span class="consumption-value">${eh(formatCurrency(stats.first))}</span></td><td><span class="consumption-value">${eh(formatCurrency(stats.avg))}</span></td><td>${consumptionVariationBadge(stats.variation)}</td><td><span class="consumption-value">${stats.activeMonths} / ${keys.length}</span><span class="consumption-subvalue">meses con consumo</span></td><td>${consumptionSignalBadge(signal)}</td><td>${serviceHistoryButton(row.service_id)}</td></tr>`;}).join('')||'<tr><td colspan="10"><div class="consumption-empty">No hay consumos confirmados dentro del rango seleccionado.</div></td></tr>';
    E.consumptionProductsTableBody.innerHTML=products.map((row)=>{const stats=rangeStats(productMonthly.get(`${row.service_id}|${row.material_key}`),keys,'quantity');const signal=stats.variation!=null&&stats.variation>30?'high':(stats.variation!=null&&stats.variation<-30?'low':'normal');const sku=row.item_sku?`SKU ${row.item_sku} · `:'';return `<tr><td class="consumption-product-cell"><strong>${eh(row.item_name)}</strong><small>${eh(row.service_name)} · ${eh(sku)}${eh(row.unit||'unidad')}</small></td><td><span class="consumption-value">${formatQty(row.range_quantity)} ${eh(row.unit||'unidad')}</span><span class="consumption-subvalue">${formatQty(row.range_orders)} pedidos</span></td><td><span class="consumption-value">${formatQty(stats.first)} ${eh(row.unit||'unidad')}</span></td><td><span class="consumption-value">${formatQty(stats.avg)} ${eh(row.unit||'unidad')}</span></td><td>${consumptionVariationBadge(stats.variation)}</td><td><span class="consumption-value">${stats.activeMonths} / ${keys.length}</span><span class="consumption-subvalue">meses con consumo</span></td><td><span class="consumption-value">${eh(formatCurrency(row.range_amount))}</span></td><td>${consumptionSignalBadge(signal)}</td><td><button class="btn btn-outline-primary btn-sm consumption-history-button" type="button" data-consumption-service="${ea(row.service_id)}" data-consumption-history="${ea(row.material_key)}"><i class="bi bi-bar-chart-line me-1"></i>Histórico</button></td></tr>`;}).join('')||'<tr><td colspan="9"><div class="consumption-empty">No hay consumos que coincidan con los filtros.</div></td></tr>';
    renderConsumptionFullRankings();
  }

  function renderConsumptionRangeIntelligence(keys,services,products,serviceMonthly,productMonthly,totalAmount,selectedServiceId) {
    const monthlyTotals=new Map(keys.map((k)=>[k,0]));S.consumptionRangeMonthlyRows.forEach((row)=>{const k=String(row.consumption_month).slice(0,7);if(monthlyTotals.has(k))monthlyTotals.set(k,number(monthlyTotals.get(k))+number(row.amount));});
    const trend=keys.map((key)=>({key,label:monthLabel(key),shortLabel:shortMonthLabel(key),amount:number(monthlyTotals.get(key))}));const monthlyAvg=keys.length?totalAmount/keys.length:0;
    E.consumptionInsightMonthTotal.textContent=formatCurrency(totalAmount);E.consumptionInsightVsAverage.innerHTML=`<span class="consumption-range-average">${eh(formatCurrency(monthlyAvg))}</span>`;E.consumptionInsightVsAverageFoot.textContent=`Promedio de ${keys.length} ${keys.length===1?'mes':'meses'} calendario`;
    const topServices=[...services].sort((a,b)=>number(b.range_amount)-number(a.range_amount)).slice(0,8).map((r)=>({name:r.service_name,amount:number(r.range_amount),share:totalAmount?number(r.range_amount)/totalAmount*100:0,serviceId:r.service_id}));const topProducts=aggregateConsumptionProducts(products,'range').sort((a,b)=>b.amount-a.amount).slice(0,8).map((r)=>({name:r.name,itemName:r.name,amount:r.amount,share:totalAmount?r.amount/totalAmount*100:0,serviceId:''}));
    const alerts=[];const recurrences=[];const durableAlerts=[];
    services.forEach((service)=>{const stats=rangeStats(serviceMonthly.get(service.service_id),keys);if(stats.variation!=null&&stats.variation>=40&&stats.last>=10000)alerts.push({severity:stats.variation>=80?3:2,impact:stats.last-stats.first,serviceId:service.service_id,serviceName:service.service_name,title:'Gasto en crecimiento dentro del rango',detail:`${formatCurrency(stats.first)} al inicio → ${formatCurrency(stats.last)} al final (${formatSignedPercent(stats.variation)}).`,icon:'bi-graph-up-arrow'});});
    products.forEach((row)=>{
      const map=productMonthly.get(`${row.service_id}|${row.material_key}`)||new Map();
      const profile=consumptionRecurrenceProfile({serviceId:row.service_id,serviceName:row.service_name,materialKey:row.material_key,materialId:row.material_id,itemName:row.item_name,sku:row.item_sku,unit:row.unit||'unidad'},keys,(key)=>map.get(key));
      if(!profile)return;recurrences.push(profile);
      if(profile.durableRepeat){const alert={severity:3,impact:profile.totalAmount,serviceId:profile.serviceId,serviceName:profile.serviceName,itemName:profile.itemName,title:'Elemento durable pedido repetidamente',detail:`${profile.itemName} tuvo consumo en ${profile.activeMonths} de los últimos ${profile.periodMonths} meses analizados · ${formatQty(profile.totalQuantity)} ${profile.unit} en ${formatQty(profile.totalOrders)} pedidos.`,icon:'bi-arrow-repeat'};alerts.push(alert);durableAlerts.push(alert);}
      else if(profile.semiDurableRepeat) alerts.push({severity:2,impact:profile.totalAmount,serviceId:profile.serviceId,serviceName:profile.serviceName,itemName:profile.itemName,title:'Elemento semidurable pedido repetidamente',detail:`${profile.itemName} aparece repetidamente. Revisar vida útil, rotura y stock físico.`,icon:'bi-arrow-repeat'});
      else if(profile.highVolume)alerts.push({severity:2,impact:profile.totalAmount,serviceId:profile.serviceId,serviceName:profile.serviceName,itemName:profile.itemName,title:'Cantidad alta de forma recurrente',detail:`${profile.itemName}: promedio ${formatQty(profile.avgActiveQuantity)} ${profile.unit} por mes activo · ${formatQty(profile.totalQuantity)} ${profile.unit} acumuladas.`,icon:'bi-boxes'});
    });
    alerts.sort((a,b)=>b.severity-a.severity||b.impact-a.impact);recurrences.sort((a,b)=>b.score-a.score||b.totalAmount-a.totalAmount);
    E.consumptionInsightAlerts.textContent=String(alerts.length);E.consumptionInsightDurables.textContent=String(durableAlerts.length);
    const metricCfg=consumptionTrendMetricConfig(),overview=consumptionOverviewMap();const metricTrend=trend.map((row)=>{const exact=overview.get(row.key);const value=metricCfg.field==='amount'?(exact?exact.amount:row.amount):(exact?number(exact[metricCfg.field]):0);return{...row,value};});const max=Math.max(1,...metricTrend.map(r=>r.value));E.consumptionTrendDescription.textContent=(metricCfg.field!=='amount'&&!S.consumptionOverviewRows.length)?`${metricCfg.label}: requiere instalar la función SQL de inteligencia para contar sin duplicar.`:`${metricCfg.label} dentro del rango seleccionado.`;E.consumptionTrendBars.innerHTML=metricTrend.map((row)=>`<div class="consumption-trend-column" title="${ea(`${row.label}: ${metricCfg.field==='amount'?formatCurrency(row.value):metricCfg.format(row.value)}`)}"><div class="consumption-trend-value">${eh(metricCfg.format(row.value))}</div><div class="consumption-trend-track"><span style="height:${Math.max(row.value>0?5:1,row.value/max*100).toFixed(1)}%"></span></div><div class="consumption-trend-label">${eh(row.shortLabel)}</div></div>`).join('');
    E.consumptionTopServices.innerHTML=topServices.map((r,i)=>rankingItemHtml(i+1,r.name,formatCurrency(r.amount),r.share,r.serviceId)).join('')||'<div class="consumption-empty compact">Sin gasto registrado.</div>';E.consumptionTopProducts.innerHTML=topProducts.map((r,i)=>rankingItemHtml(i+1,r.name,formatCurrency(r.amount),r.share,r.serviceId,r.itemName)).join('')||'<div class="consumption-empty compact">Sin productos registrados.</div>';
    renderConsumptionRecurrenceSections(recurrences);
    E.consumptionAlertsList.innerHTML=alerts.slice(0,20).map(consumptionAlertHtml).join('')||'<div class="consumption-alert-empty"><i class="bi bi-check-circle-fill"></i><div><strong>Sin desvíos relevantes</strong><span>No se detectaron patrones atípicos dentro del rango seleccionado.</span></div></div>';E.consumptionAlertsCaption.textContent=alerts.length?`${alerts.length} señales priorizadas`:'Sin señales críticas';
    const best=topServices[0];E.consumptionDecisionSummary.innerHTML=totalAmount<=0?'<strong>Sin consumo confirmado en el rango.</strong>':`${best?`<strong>${eh(best.name)}</strong> concentra el mayor gasto (${eh(formatCurrency(best.amount))}). `:''}${recurrences.length?`Se detectaron <strong>${recurrences.length}</strong> patrones recurrentes en <strong>${buildConsumptionRecurrenceServiceSummaries(recurrences).length}</strong> servicios. `:''}${alerts.length?`Hay <strong>${alerts.length}</strong> señales para revisar.`:'No se detectaron desvíos relevantes.'}${selectedServiceId?' El análisis está filtrado al servicio seleccionado.':''}`;
  }

  function serviceHistoryButton(serviceId) {return `<button class="btn btn-outline-secondary btn-sm consumption-service-history-button" type="button" data-consumption-service-history="${ea(serviceId)}"><i class="bi bi-clock-history me-1"></i>Histórico</button>`;}

  function renderConsumptionIntelligence(month, selectedServiceId) {
    const analytics = buildConsumptionIntelligence(month);
    const hasAdvanced = S.consumptionAnalyticsRows.length > 0;
    if (!E.consumptionTrendBars) return;

    E.consumptionInsightMonthTotal.textContent = formatCurrency(analytics.currentTotal);
    E.consumptionInsightVsAverage.innerHTML = consumptionVariationBadge(analytics.vsPrevious3);
    E.consumptionInsightVsAverageFoot.textContent = analytics.previous3Average > 0
      ? `Promedio 3 meses: ${formatCurrency(analytics.previous3Average)}`
      : 'Todavía no hay referencia suficiente';
    E.consumptionInsightAlerts.textContent = String(analytics.alerts.length);
    E.consumptionInsightDurables.textContent = String(analytics.durableAlerts.length);

    const metricCfg=consumptionTrendMetricConfig(),overview=consumptionOverviewMap();
    const trendRows=analytics.monthTrend.map((row)=>{const exact=overview.get(row.key);const value=metricCfg.field==='amount'?(exact?exact.amount:row.amount):(exact?number(exact[metricCfg.field]):0);return{...row,value};});
    const maxTrend=Math.max(1,...trendRows.map((row)=>row.value));
    E.consumptionTrendDescription.textContent=(metricCfg.field!=='amount'&&!S.consumptionOverviewRows.length)?`${metricCfg.label}: requiere instalar la función SQL de inteligencia para contar sin duplicar.`:`${metricCfg.label} mes a mes para detectar tendencia y estacionalidad.`;
    E.consumptionTrendBars.innerHTML=trendRows.map((row)=>{const height=Math.max(row.value>0?5:1,row.value/maxTrend*100),current=row.key===month;return`<div class="consumption-trend-column ${current?'is-current':''}" title="${ea(`${row.label}: ${metricCfg.field==='amount'?formatCurrency(row.value):metricCfg.format(row.value)}`)}"><div class="consumption-trend-value">${eh(metricCfg.format(row.value))}</div><div class="consumption-trend-track"><span style="height:${height.toFixed(1)}%"></span></div><div class="consumption-trend-label">${eh(row.shortLabel)}</div></div>`;}).join('');

    E.consumptionTopServices.innerHTML = analytics.topServices.map((row, index) => rankingItemHtml(index + 1, row.name, formatCurrency(row.amount), row.share, row.serviceId)).join('')
      || '<div class="consumption-empty compact">Sin gasto registrado en el mes.</div>';
    E.consumptionTopProducts.innerHTML = analytics.topProducts.map((row, index) => rankingItemHtml(index + 1, row.name, formatCurrency(row.amount), row.share, row.serviceId, row.itemName)).join('')
      || '<div class="consumption-empty compact">Sin productos registrados en el mes.</div>';
    renderConsumptionRecurrenceSections(analytics.recurrences);

    E.consumptionAlertsList.innerHTML = analytics.alerts.slice(0, 14).map(consumptionAlertHtml).join('')
      || `<div class="consumption-alert-empty"><i class="bi bi-check-circle-fill"></i><div><strong>Sin desvíos relevantes</strong><span>No se detectaron patrones fuera de los umbrales configurados para ${eh(monthLabel(month))}.</span></div></div>`;
    E.consumptionAlertsCaption.textContent = analytics.alerts.length
      ? `${analytics.alerts.length} señales priorizadas · ordenadas por impacto`
      : 'Sin señales críticas';

    E.consumptionDecisionSummary.innerHTML = buildConsumptionDecisionSummary(analytics, selectedServiceId, hasAdvanced);
  }

  function buildConsumptionIntelligence(month) {
    const rows = S.consumptionAnalyticsRows || [];
    const monthKeys = previousMonthKeys(month, 12);
    const amountByMonth = new Map(monthKeys.map((key) => [key, 0]));
    const serviceMonth = new Map();
    const productMonth = new Map();

    rows.forEach((row) => {
      const key = String(row.consumption_month || '').slice(0, 7);
      if (!amountByMonth.has(key)) return;
      amountByMonth.set(key, number(amountByMonth.get(key)) + number(row.amount));
      const serviceKey = String(row.service_id);
      if (!serviceMonth.has(serviceKey)) serviceMonth.set(serviceKey, { serviceId: row.service_id, name: row.service_name, months: new Map(monthKeys.map((k) => [k, 0])) });
      serviceMonth.get(serviceKey).months.set(key, number(serviceMonth.get(serviceKey).months.get(key)) + number(row.amount));
      const productKey = `${row.service_id}|${row.material_key}`;
      if (!productMonth.has(productKey)) productMonth.set(productKey, {
        serviceId: row.service_id, serviceName: row.service_name, materialKey: row.material_key, materialId: row.material_id,
        itemName: row.item_name, sku: row.item_sku, unit: row.unit || 'unidad',
        months: new Map(monthKeys.map((k) => [k, { quantity: 0, amount: 0, orders: 0 }]))
      });
      const bucket = productMonth.get(productKey).months.get(key);
      bucket.quantity += number(row.quantity); bucket.amount += number(row.amount); bucket.orders += number(row.orders);
    });

    const advancedAvailable = rows.length > 0;
    if (!advancedAvailable) amountByMonth.set(month, S.consumptionServiceRows.reduce((sum, row) => sum + number(row.month_amount), 0));
    const currentTotal = number(amountByMonth.get(month));
    const prevKeys = monthKeys.slice(-4, -1);
    const previous3Average = advancedAvailable
      ? (prevKeys.length ? prevKeys.reduce((sum, key) => sum + number(amountByMonth.get(key)), 0) / prevKeys.length : 0)
      : S.consumptionServiceRows.reduce((sum, row) => sum + number(row.avg_previous_3_amount), 0);
    const vsPrevious3 = previous3Average > 0 ? ((currentTotal - previous3Average) / previous3Average) * 100 : null;
    const monthTrend = monthKeys.map((key) => ({ key, amount: number(amountByMonth.get(key)), label: monthLabel(key), shortLabel: shortMonthLabel(key) }));

    let currentServiceRows = [...serviceMonth.values()].map((row) => ({ ...row, amount: number(row.months.get(month)) })).filter((row) => row.amount > 0).sort((a,b)=>b.amount-a.amount);
    if (!advancedAvailable) currentServiceRows = S.consumptionServiceRows.filter((row)=>number(row.month_amount)>0).map((row)=>({ serviceId:row.service_id, name:row.service_name, amount:number(row.month_amount), months:new Map() })).sort((a,b)=>b.amount-a.amount);
    const topServices = currentServiceRows.slice(0, 8).map((row) => ({ ...row, share: currentTotal > 0 ? row.amount / currentTotal * 100 : 0 }));

    const productAggregate = new Map();
    if (advancedAvailable) [...productMonth.values()].forEach((row) => {
      const current = row.months.get(month); if (!current || current.amount <= 0) return;
      const key = row.materialId ? `material:${row.materialId}` : (row.sku ? `sku:${normalize(row.sku)}` : `name:${normalize(row.itemName)}`);
      if (!productAggregate.has(key)) productAggregate.set(key, { name: row.itemName, itemName: row.itemName, amount: 0, serviceId: '' });
      productAggregate.get(key).amount += current.amount;
    });
    if (!advancedAvailable) S.consumptionRows.filter((row)=>number(row.month_amount)>0).forEach((row)=>{
      const key=row.material_id ? `material:${row.material_id}` : (row.item_sku ? `sku:${normalize(row.item_sku)}` : `name:${normalize(row.item_name)}`);
      if (!productAggregate.has(key)) productAggregate.set(key,{name:row.item_name,itemName:row.item_name,amount:0,serviceId:''});
      productAggregate.get(key).amount += number(row.month_amount);
    });
    const topProducts = [...productAggregate.values()].sort((a,b)=>b.amount-a.amount).slice(0,8).map((row)=>({ ...row, share: currentTotal > 0 ? row.amount/currentTotal*100 : 0 }));

    const alerts=[]; const durableAlerts=[]; const recurrences=[];
    if (advancedAvailable) currentServiceRows.forEach((service) => {
      const current=service.amount; const prev=prevKeys.map((key)=>number(service.months.get(key))); const avg=prev.length?prev.reduce((a,b)=>a+b,0)/prev.length:0; const variation=avg>0?(current-avg)/avg*100:null;
      if (variation != null && variation >= 35 && current >= 10000) alerts.push({ type:'service-spike', severity: variation >= 70 ? 3 : 2, impact: current-avg, serviceId:service.serviceId, serviceName:service.name, title:'Gasto del servicio por encima de lo habitual', detail:`${formatCurrency(current)} en el mes · ${formatSignedPercent(variation)} frente al promedio de 3 meses.`, icon:'bi-graph-up-arrow' });
      const last4=monthKeys.slice(-4).map((key)=>number(service.months.get(key)));
      if (last4.every((value)=>value>0) && last4[1]>last4[0]*1.05 && last4[2]>last4[1]*1.05 && last4[3]>last4[2]*1.05) alerts.push({ type:'service-growth', severity:2, impact:last4[3]-last4[0], serviceId:service.serviceId, serviceName:service.name, title:'Crecimiento sostenido del gasto', detail:`El gasto aumentó durante 4 meses consecutivos: ${formatCurrency(last4[0])} → ${formatCurrency(last4[3])}.`, icon:'bi-arrow-up-right-circle' });
    });

    if (advancedAvailable) [...productMonth.values()].forEach((row) => {
      const current=row.months.get(month)||{quantity:0,amount:0,orders:0};
      const prev=prevKeys.map((key)=>number(row.months.get(key)?.quantity)); const avg=prev.length?prev.reduce((a,b)=>a+b,0)/prev.length:0; const activePrev=prev.filter((value)=>value>0).length; const variation=avg>0?(current.quantity-avg)/avg*100:null;
      if (current.quantity>0 && variation!=null && variation>=50 && activePrev>=2) alerts.push({ type:'product-spike', severity:variation>=100?3:2, impact:current.amount, serviceId:row.serviceId, serviceName:row.serviceName, itemName:row.itemName, title:'Aumento fuerte de un insumo', detail:`${row.itemName}: ${formatQty(current.quantity)} ${row.unit} · ${formatSignedPercent(variation)} frente al promedio reciente.`, icon:'bi-exclamation-diamond' });
      const profile=consumptionRecurrenceProfile(row,monthKeys,(key)=>row.months.get(key));
      if(!profile) return;
      recurrences.push(profile);
      if(profile.durableRepeat){
        const alert={type:'durable-repeat',severity:3,impact:profile.totalAmount,serviceId:profile.serviceId,serviceName:profile.serviceName,itemName:profile.itemName,title:'Reposición reiterada de un elemento durable',detail:`${profile.itemName} apareció en ${profile.activeMonths} de los últimos ${profile.periodMonths} meses · ${formatQty(profile.totalQuantity)} ${profile.unit} en ${formatQty(profile.totalOrders)} pedidos. No necesita ser consecutivo para quedar marcado.`,icon:'bi-arrow-repeat'};
        alerts.push(alert);durableAlerts.push(alert);
      } else if(profile.semiDurableRepeat){
        alerts.push({type:'semidurable-repeat',severity:2,impact:profile.totalAmount,serviceId:profile.serviceId,serviceName:profile.serviceName,itemName:profile.itemName,title:'Reposición reiterada de un elemento semidurable',detail:`${profile.itemName} apareció en ${profile.activeMonths} de los últimos ${profile.periodMonths} meses. Conviene validar vida útil, rotura y stock físico.`,icon:'bi-arrow-repeat'});
      } else if(profile.highVolume){
        alerts.push({type:'high-volume-repeat',severity:2,impact:profile.totalAmount,serviceId:profile.serviceId,serviceName:profile.serviceName,itemName:profile.itemName,title:'Cantidad alta de forma recurrente',detail:`${profile.itemName}: promedio ${formatQty(profile.avgActiveQuantity)} ${profile.unit} por mes activo · ${formatQty(profile.totalQuantity)} ${profile.unit} en los últimos ${profile.periodMonths} meses.`,icon:'bi-boxes'});
      } else if(profile.frequent && profile.rising){
        alerts.push({type:'frequent-rising',severity:2,impact:profile.currentAmount,serviceId:profile.serviceId,serviceName:profile.serviceName,itemName:profile.itemName,title:'Insumo frecuente y en aumento',detail:`${profile.itemName} tuvo consumo en ${profile.activeMonths}/${profile.periodMonths} meses y el último mes quedó por encima de su promedio reciente.`,icon:'bi-calendar-check'});
      }
    });

    const unique=new Map();alerts.forEach((alert)=>{const key=`${alert.type}|${alert.serviceId}|${normalize(alert.itemName||'')}`;if(!unique.has(key)||unique.get(key).severity<alert.severity)unique.set(key,alert);});
    const sortedAlerts=[...unique.values()].sort((a,b)=>b.severity-a.severity||b.impact-a.impact);
    recurrences.sort((a,b)=>b.score-a.score||b.totalAmount-a.totalAmount);
    return { currentTotal, previous3Average, vsPrevious3, monthTrend, topServices, topProducts, alerts:sortedAlerts, durableAlerts, recurrences, recurrenceServices:buildConsumptionRecurrenceServiceSummaries(recurrences) };
  }

  function consumptionRecurrenceHtml(row) {
    const classes=[row.durableRepeat?'is-durable':'',row.semiDurableRepeat?'is-semidurable':'',row.highVolume?'is-volume':'',row.frequent?'is-frequent':''].filter(Boolean).join(' ');
    const last=row.lastMonth?monthLabel(row.lastMonth):'Sin dato';
    return `<article class="consumption-recurrence-item ${classes}">
      <div class="consumption-recurrence-head"><strong>${eh(row.itemName)}</strong><span>${eh(row.pattern)}</span></div>
      <div class="consumption-recurrence-service">${eh(row.serviceName)}</div>
      <div class="consumption-recurrence-metrics"><span><b>${row.activeMonths}/${row.periodMonths}</b> meses recientes</span>${row.totalMonths>row.periodMonths?`<span><b>${row.activeMonths12}/${row.totalMonths}</b> meses del histórico</span>`:''}<span><b>${formatQty(row.totalQuantity)}</b> ${eh(row.unit)}</span><span><b>${formatQty(row.totalOrders)}</b> pedidos</span><span><b>${formatQty(row.avgActiveQuantity)}</b> ${eh(row.unit)}/mes activo</span><span>${eh(formatCurrency(row.totalAmount))}</span><span>Último: ${eh(last)}</span></div>
      <div class="consumption-recurrence-actions"><button class="btn btn-sm btn-outline-secondary" type="button" data-consumption-focus-service="${ea(row.serviceId)}" data-consumption-focus-item="${ea(row.itemName)}">Ver detalle</button><button class="btn btn-sm btn-primary" type="button" data-consumption-studio-open="1" data-consumption-studio-service="${ea(row.serviceId)}" data-consumption-studio-material="${ea(row.materialKey||'')}" data-consumption-studio-item="${ea(row.itemName)}"><i class="bi bi-graph-up-arrow me-1"></i>Analizar evolución</button></div>
    </article>`;
  }

  function consumptionAlertHtml(alert) {
    const severityClass = alert.severity >= 3 ? 'critical' : (alert.severity === 2 ? 'warning' : 'info');
    return `<article class="consumption-alert-item ${severityClass}">
      <div class="consumption-alert-icon"><i class="bi ${ea(alert.icon)}"></i></div>
      <div class="consumption-alert-copy"><span>${eh(alert.serviceName)}</span><strong>${eh(alert.title)}</strong><p>${eh(alert.detail)}</p></div>
      <div class="d-flex flex-column gap-1">${alert.itemName?`<button class="btn btn-sm btn-primary" type="button" data-consumption-studio-open="1" data-consumption-studio-service="${ea(alert.serviceId)}" data-consumption-studio-item="${ea(alert.itemName)}"><i class="bi bi-graph-up-arrow me-1"></i>Evolución</button>`:''}<button class="btn btn-sm btn-outline-primary" type="button" data-consumption-audit="Alerta operativa" data-consumption-audit-service="${ea(alert.serviceId)}" ${alert.itemName ? `data-consumption-audit-material="${ea(alert.itemName)}"` : ''}>Investigar</button></div>
    </article>`;
  }

  function rankingItemHtml(position, name, value, share, serviceId, itemName='') {
    return `<button class="consumption-ranking-item" type="button" data-consumption-focus-service="${ea(serviceId || '')}" ${itemName ? `data-consumption-focus-item="${ea(itemName)}"` : ''}>
      <span class="consumption-ranking-position">${position}</span><span class="consumption-ranking-name">${eh(name)}</span><span class="consumption-ranking-value">${eh(value)}<small>${formatPercent(share)} del gasto</small></span>
    </button>`;
  }

  function buildConsumptionDecisionSummary(analytics, selectedServiceId, hasAdvanced) {
    if (!hasAdvanced) return '<strong>Analítica avanzada no disponible.</strong> El detalle mensual sigue funcionando. Revisá el aviso superior para ver el error técnico exacto.';
    if (analytics.currentTotal <= 0) return '<strong>Sin consumo confirmado en el mes.</strong> No hay pedidos entregados para analizar.';
    const pieces=[];
    if (analytics.vsPrevious3 != null) pieces.push(`El gasto está <strong>${Math.abs(analytics.vsPrevious3).toLocaleString('es-AR',{maximumFractionDigits:1})}% ${analytics.vsPrevious3>=0?'por encima':'por debajo'}</strong> del promedio reciente.`);
    if (analytics.topServices[0]) pieces.push(`<strong>${eh(analytics.topServices[0].name)}</strong> es el mayor gasto del período (${eh(formatCurrency(analytics.topServices[0].amount))}).`);
    if (analytics.durableAlerts.length) pieces.push(`Hay <strong>${analytics.durableAlerts.length}</strong> reposiciones reiteradas de elementos durables para revisar.`);
    if (analytics.recurrences?.length) pieces.push(`Se detectaron <strong>${analytics.recurrences.length}</strong> patrones recurrentes en <strong>${analytics.recurrenceServices?.length || buildConsumptionRecurrenceServiceSummaries(analytics.recurrences).length}</strong> servicios.`);
    else if (!analytics.alerts.length) pieces.push('No se detectaron patrones operativos atípicos con los umbrales actuales.');
    if (selectedServiceId) pieces.push('El análisis está filtrado al servicio seleccionado.');
    return pieces.join(' ');
  }

  function handleConsumptionInsightClick(event) {
    const drill=event.target.closest('[data-consumption-audit]');
    if(drill){openConsumptionAudit(drill.dataset.consumptionAudit,drill.dataset.consumptionAuditService||'',drill.dataset.consumptionAuditMaterial||'');return;}
    if(E.consumptionAuditModal?.contains(event.target)){
      const nested=event.target.closest('[data-consumption-service-history],[data-consumption-product-history]');
      if(nested){event.preventDefault();const service=nested.dataset.consumptionServiceHistory;const product=nested.dataset.consumptionProductHistory;const name=nested.dataset.consumptionProductName||'';const productService=nested.dataset.consumptionProductService||'';E.consumptionAuditModal.addEventListener('hidden.bs.modal',()=>{if(service)openConsumptionServiceHistory(service);else if(product)openConsumptionProductHistory(product,name,productService);},{once:true});M.consumptionAudit.hide();return;}
    }
    const studioButton=event.target.closest('[data-consumption-studio-open]');
    if(studioButton){
      openConsumptionAnalyticsStudio(studioButton.dataset.consumptionStudioService||'', studioButton.dataset.consumptionStudioMaterial||'', studioButton.dataset.consumptionStudioItem||'');
      return;
    }
    const productHistoryButton=event.target.closest('[data-consumption-product-history]');
    if(productHistoryButton){
      openConsumptionProductHistory(productHistoryButton.dataset.consumptionProductHistory, productHistoryButton.dataset.consumptionProductName || '', productHistoryButton.dataset.consumptionProductService || '');
      return;
    }
    const historyButton=event.target.closest('[data-consumption-service-history]');
    if(historyButton){openConsumptionServiceHistory(historyButton.dataset.consumptionServiceHistory);return;}
    const button=event.target.closest('[data-consumption-focus-service]');
    if (!button) return;
    const serviceId=button.dataset.consumptionFocusService || '';
    const item=button.dataset.consumptionFocusItem || '';
    if (serviceId && E.consumptionServiceFilter.value !== serviceId) {
      E.consumptionServiceFilter.value=serviceId;
      E.consumptionSearch.value=item;
      loadConsumptionReport(true);
      return;
    }
    E.consumptionSearch.value=item;
    renderConsumption();
    E.consumptionProductsTableBody?.closest('.section-card')?.scrollIntoView({behavior:'smooth',block:'start'});
  }

  function previousMonthKeys(month, count) {
    const [year, mon]=String(month).split('-').map(Number);
    const base=new Date(year, mon-1, 15);
    const out=[];
    for(let i=count-1;i>=0;i-=1){const d=new Date(base.getFullYear(),base.getMonth()-i,15);out.push(monthInputValue(d));}
    return out;
  }

  function shortMonthLabel(value) {
    const [year, month]=String(value).split('-').map(Number);
    return new Intl.DateTimeFormat('es-AR',{month:'short'}).format(new Date(year,month-1,15)).replace('.','');
  }

  function compactCurrency(value) {
    const n=number(value);
    if (Math.abs(n)>=1000000) return `$ ${(n/1000000).toLocaleString('es-AR',{maximumFractionDigits:1})}M`;
    if (Math.abs(n)>=1000) return `$ ${(n/1000).toLocaleString('es-AR',{maximumFractionDigits:0})}k`;
    return formatCurrency(n);
  }

  function formatSignedPercent(value) {
    const n=number(value); return `${n>=0?'+':''}${n.toLocaleString('es-AR',{maximumFractionDigits:1})}%`;
  }

  function trailingPositiveStreak(values) {
    let count=0; for(let i=values.length-1;i>=0;i-=1){if(number(values[i])>0) count+=1; else break;} return count;
  }

  function consumptionItemClassification(meta) {
    const material=S.materials.find((item)=>item.id===meta.materialId);
    const text=normalize(`${meta.itemName||meta.name||''} ${material?.name||''} ${material?.category||''} ${material?.detail||''}`);
    const durableTerms=['escoba','escobillon','balde','mopa','lampazo','cabo','pala','secador','haragan','pulverizador','rociador','cepillo','plumero','carro','dispenser','jarra','embudo','recogedor','porta mopa','medidor','globo telarana'];
    const semiTerms=['microfibra','rejilla','trapo','esponja','fibra','guante','ballerina','paño','pano','cobertor'];
    if(durableTerms.some((term)=>text.includes(term))) return {key:'durable',label:'Durable',riskWeight:1};
    if(semiTerms.some((term)=>text.includes(term))) return {key:'semidurable',label:'Semidurable',riskWeight:.55};
    return {key:'consumable',label:'Consumible',riskWeight:.2};
  }

  function consumptionClassificationBadge(meta) {
    const c=consumptionItemClassification(meta);
    return `<span class="consumption-classification is-${ea(c.key)}">${eh(c.label)}</span>`;
  }

  function isDurableConsumptionItem(row) {
    return consumptionItemClassification({materialId:row.materialId,itemName:row.itemName}).key==='durable';
  }

  function maxPositiveStreak(values) {
    let best=0,current=0;
    values.forEach((value)=>{if(number(value)>0){current+=1;best=Math.max(best,current);}else current=0;});
    return best;
  }

  function consumptionRecurrenceProfile(meta, monthKeys, bucketGetter) {
    const keys=[...monthKeys];
    if(!keys.length) return null;
    const buckets=keys.map((key)=>{const raw=bucketGetter(key)||{};return{key,quantity:number(raw.quantity),amount:number(raw.amount),orders:number(raw.orders)};});
    const recentCount=Math.min(6,buckets.length);
    const recent=buckets.slice(-recentCount);
    const activeRecent=recent.filter((b)=>b.quantity>0);
    const activeAll=buckets.filter((b)=>b.quantity>0);
    if(!activeAll.length) return null;
    const totalQuantity=recent.reduce((sum,b)=>sum+b.quantity,0);
    const totalAmount=recent.reduce((sum,b)=>sum+b.amount,0);
    const totalOrders=recent.reduce((sum,b)=>sum+b.orders,0);
    const avgActiveQuantity=activeRecent.length?totalQuantity/activeRecent.length:0;
    const avgActiveAmount=activeRecent.length?totalAmount/activeRecent.length:0;
    const recentValues=recent.map((b)=>b.quantity);
    const streak=trailingPositiveStreak(recentValues);
    const maxStreak=maxPositiveStreak(recentValues);
    const lastActive=[...buckets].reverse().find((b)=>b.quantity>0);
    const lastActiveIndex=lastActive?keys.indexOf(lastActive.key):-1;
    const monthsSinceLast=lastActiveIndex>=0?keys.length-1-lastActiveIndex:999;
    const classification=consumptionItemClassification({materialId:meta.materialId,itemName:meta.itemName});
    const durable=classification.key==='durable';
    const semiDurable=classification.key==='semidurable';
    const recentRatio=recentCount?activeRecent.length/recentCount:0;
    const allRatio=keys.length?activeAll.length/keys.length:0;
    const durableRepeat=durable && (activeRecent.length>=2 || (activeAll.length>=3 && monthsSinceLast<=2));
    const semiDurableRepeat=semiDurable && (activeRecent.length>=3 || (activeAll.length>=4 && monthsSinceLast<=2));
    const frequent=(recentCount>=4 && activeRecent.length>=Math.max(3,Math.ceil(recentCount*.65))) || (keys.length>=8 && activeAll.length>=Math.ceil(keys.length*.65) && monthsSinceLast<=2);
    const repeated=activeRecent.length>=3 || (recentCount<=3 && activeRecent.length>=2);
    const highVolume=(activeRecent.length>=2 && (avgActiveQuantity>=2.5 || totalQuantity>=8 || totalOrders>=5));
    const previousActive=recent.slice(0,-1).filter((b)=>b.quantity>0);
    const previousAverage=previousActive.length?previousActive.reduce((sum,b)=>sum+b.quantity,0)/previousActive.length:0;
    const current=recent[recent.length-1]||{quantity:0,amount:0,orders:0};
    const rising=current.quantity>0 && previousActive.length>=2 && previousAverage>0 && current.quantity>=previousAverage*1.5;
    const candidate=durableRepeat || semiDurableRepeat || frequent || repeated || highVolume;
    if(!candidate) return null;
    let pattern='Recurrente';
    let patternType='recurring';
    if(durableRepeat){pattern='Durable repetido';patternType='durable';}
    else if(semiDurableRepeat){pattern='Semidurable repetido';patternType='semidurable';}
    else if(highVolume){pattern='Cantidad alta recurrente';patternType='volume';}
    else if(frequent){pattern='Muy frecuente';patternType='frequent';}
    if(rising && patternType==='recurring'){pattern='Recurrente en aumento';patternType='rising';}
    const score=(durableRepeat?60:0)+(semiDurableRepeat?30:0)+(highVolume?30:0)+(frequent?25:0)+(rising?15:0)+activeRecent.length*9+activeAll.length*2+Math.min(18,totalOrders*2)+Math.min(15,avgActiveQuantity*3)+Math.min(10,totalAmount/20000);
    return {
      serviceId:meta.serviceId,serviceName:meta.serviceName,materialKey:meta.materialKey||'',materialId:meta.materialId||null,itemName:meta.itemName,sku:meta.sku||'',unit:meta.unit||'unidad',
      activeMonths:activeRecent.length,periodMonths:recentCount,activeMonths12:activeAll.length,totalMonths:keys.length,totalQuantity,totalAmount,totalOrders,avgActiveQuantity,avgActiveAmount,
      streak,maxStreak,lastMonth:lastActive?.key||'',monthsSinceLast,durable,semiDurable,classification:classification.key,durableRepeat,semiDurableRepeat,frequent,highVolume,rising,recentRatio,allRatio,pattern,patternType,score,currentQuantity:current.quantity,currentAmount:current.amount
    };
  }

  function filterConsumptionRecurrences(rows) {
    const filter=E.consumptionRecurringFilter?.value||'all';
    if(filter==='durable') return rows.filter((r)=>r.durableRepeat);
    if(filter==='semidurable') return rows.filter((r)=>r.semiDurableRepeat);
    if(filter==='volume') return rows.filter((r)=>r.highVolume);
    if(filter==='frequent') return rows.filter((r)=>r.frequent);
    return rows;
  }

  function buildConsumptionRecurrenceServiceSummaries(rows) {
    const map=new Map();
    rows.forEach((row)=>{
      if(!map.has(row.serviceId)) map.set(row.serviceId,{serviceId:row.serviceId,serviceName:row.serviceName,items:[],durables:0,semidurables:0,highVolume:0,frequent:0,totalAmount:0,totalQuantity:0,score:0});
      const service=map.get(row.serviceId);service.items.push(row);service.durables+=row.durableRepeat?1:0;service.semidurables+=row.semiDurableRepeat?1:0;service.highVolume+=row.highVolume?1:0;service.frequent+=row.frequent?1:0;service.totalAmount+=row.totalAmount;service.totalQuantity+=row.totalQuantity;service.score+=row.score;
    });
    return [...map.values()].map((service)=>({...service,items:service.items.sort((a,b)=>b.score-a.score||b.totalAmount-a.totalAmount)})).sort((a,b)=>b.durables-a.durables||b.score-a.score||b.totalAmount-a.totalAmount);
  }

  function consumptionRecurrenceServiceHtml(row) {
    const flags=[];
    if(row.durables) flags.push(`<span class="is-danger">${row.durables} durable${row.durables===1?'':'s'}</span>`);
    if(row.semidurables) flags.push(`<span>${row.semidurables} semidurable${row.semidurables===1?'':'s'}</span>`);
    if(row.highVolume) flags.push(`<span>${row.highVolume} cantidad alta</span>`);
    if(row.frequent) flags.push(`<span>${row.frequent} muy frecuente${row.frequent===1?'':'s'}</span>`);
    const items=row.items.slice(0,4).map((item)=>`<li><strong>${eh(item.itemName)}</strong><span>${item.activeMonths}/${item.periodMonths} meses · ${formatQty(item.totalQuantity)} ${eh(item.unit)} · ${formatQty(item.totalOrders)} pedidos</span></li>`).join('');
    return `<article class="consumption-recurrence-service-card"><div class="consumption-recurrence-service-title"><div><strong>${eh(row.serviceName)}</strong><small>${row.items.length} ${row.items.length===1?'patrón':'patrones'} recurrentes</small></div><button type="button" class="btn btn-sm btn-outline-primary" data-consumption-focus-service="${ea(row.serviceId)}">Ver servicio</button></div><div class="consumption-recurrence-service-flags">${flags.join('')}</div><ul>${items}</ul></article>`;
  }

  function renderConsumptionRecurrenceSections(allRows) {
    const rows=filterConsumptionRecurrences(allRows);
    const services=buildConsumptionRecurrenceServiceSummaries(rows);
    const durableCount=allRows.filter((r)=>r.durableRepeat).length;
    const semiDurableCount=allRows.filter((r)=>r.semiDurableRepeat).length;
    const volumeCount=allRows.filter((r)=>r.highVolume).length;
    if(E.consumptionRecurringBadge) E.consumptionRecurringBadge.textContent=`${allRows.length} patrones · ${durableCount} durables · ${semiDurableCount} semidurables · ${volumeCount} de cantidad alta`;
    if(E.consumptionRecurringServiceCount) E.consumptionRecurringServiceCount.textContent=`${services.length} ${services.length===1?'servicio':'servicios'}`;
    if(E.consumptionRecurringDetailCount) E.consumptionRecurringDetailCount.textContent=`${rows.length} ${rows.length===1?'patrón':'patrones'}`;
    if(E.consumptionRecurringServices) E.consumptionRecurringServices.innerHTML=services.map(consumptionRecurrenceServiceHtml).join('')||'<div class="consumption-empty compact">No hay servicios con recurrencias para el filtro seleccionado.</div>';
    if(E.consumptionRecurringList) E.consumptionRecurringList.innerHTML=rows.map(consumptionRecurrenceHtml).join('')||'<div class="consumption-empty compact">No se detectaron patrones recurrentes con este filtro.</div>';
  }


  function consumptionMaterialIdentity(row) {
    return row.material_key || (row.material_id ? `material:${row.material_id}` : (row.item_sku ? `sku:${normalize(row.item_sku)}` : `name:${normalize(row.item_name)}`));
  }

  function aggregateConsumptionProducts(rows, mode) {
    const map=new Map();
    rows.forEach((row)=>{
      const quantity=number(mode==='range'?row.range_quantity:row.month_quantity);
      const amount=number(mode==='range'?row.range_amount:row.month_amount);
      if(quantity<=0 && amount<=0) return;
      const key=consumptionMaterialIdentity(row);
      if(!map.has(key)) map.set(key,{materialKey:key,materialId:row.material_id||null,name:row.item_name||'Insumo',sku:row.item_sku||'',unit:row.unit||'unidad',quantity:0,amount:0,orders:0,previousQuantity:0,services:new Set(),serviceRows:[]});
      const item=map.get(key);item.quantity+=quantity;item.amount+=amount;item.orders+=number(mode==='range'?row.range_orders:row.month_orders);item.previousQuantity+=number(mode==='range'?0:row.previous_month_quantity);item.services.add(row.service_id);item.serviceRows.push(row);
    });
    return [...map.values()].map((row)=>({...row,serviceCount:row.services.size}));
  }

  function sortConsumptionProductRanking(rows) {
    const mode=E.consumptionProductRankingSort?.value||'amount';
    const field=mode==='quantity'?'quantity':mode==='orders'?'orders':mode==='services'?'serviceCount':'amount';
    return [...rows].sort((a,b)=>number(b[field])-number(a[field]) || number(b.amount)-number(a.amount));
  }

  function consumptionProductMonthlyComparison(materialKey) {
    const source=getConsumptionMode()==='range'?S.consumptionRangeMonthlyRows:S.consumptionAnalyticsRows;
    const serviceId=E.consumptionServiceFilter.value||'';
    let currentKey,previousKey;
    if(getConsumptionMode()==='range'){
      const keys=consumptionRangeMonthKeys();currentKey=keys[keys.length-1]||'';previousKey=keys[keys.length-2]||previousMonthKey(currentKey);
    }else{currentKey=E.consumptionMonth.value||monthInputValue(new Date());previousKey=previousMonthKey(currentKey);}
    const aggregate=(key)=>{let quantity=0,amount=0;for(const row of (source||[])){if(String(row.consumption_month||'').slice(0,7)!==key)continue;if(serviceId&&row.service_id!==serviceId)continue;if(consumptionMaterialIdentity(row)!==materialKey)continue;quantity+=number(row.quantity);amount+=number(row.amount);}return{quantity,amount,price:quantity>0?amount/quantity:0};};
    const current=aggregate(currentKey),previous=aggregate(previousKey);
    return {currentKey,previousKey,current,previous,quantityVariation:previous.quantity>0?(current.quantity-previous.quantity)/previous.quantity*100:null,priceVariation:previous.price>0?(current.price-previous.price)/previous.price*100:null,spendVariation:previous.amount>0?(current.amount-previous.amount)/previous.amount*100:null};
  }

  function buildConsumptionFullRankings() {
    const mode=getConsumptionMode();
    const serviceId=E.consumptionServiceFilter.value||'';
    if(mode==='range'){
      const keys=consumptionRangeMonthKeys();const serviceMonthly=rangeServiceMonthlyMap();
      const services=S.consumptionRangeServiceRows.filter((r)=>(!serviceId||r.service_id===serviceId)&&number(r.range_orders)>0).map((r)=>{const stats=rangeStats(serviceMonthly.get(r.service_id),keys);return{serviceId:r.service_id,name:r.service_name,amount:number(r.range_amount),orders:number(r.range_orders),products:number(r.range_products),variation:stats.variation};}).sort((a,b)=>b.amount-a.amount);
      const products=aggregateConsumptionProducts(S.consumptionRangeRows.filter((r)=>!serviceId||r.service_id===serviceId),'range').map((r)=>{const cmp=consumptionProductMonthlyComparison(r.materialKey);return{...r,variation:cmp.quantityVariation,priceVariation:cmp.priceVariation,currentUnitPrice:cmp.current.price,previousUnitPrice:cmp.previous.price,spendVariation:cmp.spendVariation,classification:consumptionItemClassification(r).key};});
      const sortedProducts=sortConsumptionProductRanking(products);
      return {services,products:sortedProducts,total:services.reduce((s,r)=>s+r.amount,0),period:consumptionPeriodLabel()};
    }
    const services=S.consumptionServiceRows.filter((r)=>(!serviceId||r.service_id===serviceId)&&number(r.month_orders)>0).map((r)=>({serviceId:r.service_id,name:r.service_name,amount:number(r.month_amount),orders:number(r.month_orders),products:number(r.month_products),variation:number(r.previous_month_amount)>0?(number(r.month_amount)-number(r.previous_month_amount))/number(r.previous_month_amount)*100:null})).sort((a,b)=>b.amount-a.amount);
    const products=sortConsumptionProductRanking(aggregateConsumptionProducts(S.consumptionRows.filter((r)=>!serviceId||r.service_id===serviceId),'month').map((r)=>{const cmp=consumptionProductMonthlyComparison(r.materialKey);return{...r,variation:cmp.quantityVariation,priceVariation:cmp.priceVariation,currentUnitPrice:cmp.current.price|| (r.quantity>0?r.amount/r.quantity:0),previousUnitPrice:cmp.previous.price,spendVariation:cmp.spendVariation,classification:consumptionItemClassification(r).key};}));
    return {services,products,total:services.reduce((s,r)=>s+r.amount,0),period:monthLabel(E.consumptionMonth.value||monthInputValue(new Date()))};
  }

  // Los porcentajes de Pareto se basan exclusivamente en el gasto CONFIRMADO.
  function consumptionCumulativeShares(rows,total) {
    let accrued=0;
    return rows.map((r)=>{accrued+=number(r.amount);return total>0?Math.min(100,accrued/total*100):0;});
  }

  // Detalle mensual obtenido de la misma fuente de consumo ENTREGADO del ranking.
  // La fecha de contabilización proviene del cambio de estado a Entregado (o fallback SQL),
  // y NO debe confundirse con la fecha de creación del pedido.
  function consumptionConfirmedMonthlyService(serviceId,expectedAmount=null) {
    const source=getConsumptionMode()==='range'?S.consumptionRangeMonthlyRows:S.consumptionAnalyticsRows;
    const monthly=new Map();
    (source||[]).forEach((r)=>{
      if(r.service_id!==serviceId)return;
      const month=String(r.consumption_month||'').slice(0,7);
      if(!/^\d{4}-\d{2}$/.test(month))return;
      monthly.set(month,number(monthly.get(month))+number(r.amount));
    });
    const rows=[...monthly.entries()].map(([month,amount])=>({month,amount})).sort((a,b)=>a.month.localeCompare(b.month));
    const sum=rows.reduce((v,r)=>v+r.amount,0);
    const reconciled=expectedAmount==null||Math.abs(sum-number(expectedAmount))<0.025;
    const peak=reconciled?[...rows].sort((a,b)=>b.amount-a.amount)[0]||null:null;
    return {rows,peak,sum,reconciled};
  }

  function consumptionMetricBars(rows,type,metric) {
    const field=metric==='orders'?'orders':metric==='services'?'serviceCount':metric==='quantity'?'quantity':'amount';
    const sorted=[...rows].sort((a,b)=>number(b[field])-number(a[field])||number(b.amount)-number(a.amount)).slice(0,10),max=Math.max(1,...sorted.map((r)=>number(r[field]))),total=sorted.reduce((sum,r)=>sum+number(r[field]),0);
    const valueLabel=(r)=>field==='amount'?formatCurrency(r.amount):field==='quantity'?`${formatQty(r.quantity)} ${r.unit||''}`:field==='services'?`${formatQty(r.serviceCount)} servicios`:`${formatQty(r.orders)} pedidos`;
    return sorted.map((r,i)=>`<button type="button" class="consumption-share-row" ${type==='service'?`data-consumption-service-history="${ea(r.serviceId)}"`:`data-consumption-product-history="${ea(r.materialKey)}" data-consumption-product-name="${ea(r.name)}"`}><span class="consumption-share-rank">${i+1}</span><span class="consumption-share-name">${eh(r.name)}</span><span class="consumption-share-track"><i style="width:${Math.max(2,number(r[field])/max*100).toFixed(1)}%"></i></span><strong>${eh(valueLabel(r))}</strong><small>${total>0?formatPercent(number(r[field])/total*100):'0%'} del Top 10</small></button>`).join('')||'<div class="consumption-empty compact">Sin datos para el período.</div>';
  }

  function consumptionParetoCount(rows,total,target=.8) {
    if(total<=0)return 0;let acc=0;for(let i=0;i<rows.length;i+=1){acc+=number(rows[i].amount);if(acc/total>=target)return i+1;}return rows.length;
  }

  function buildConsumptionServicePriorities(data=buildConsumptionFullRankings()) {
    const recurrences=currentConsumptionRecurrences();
    const byService=new Map();recurrences.forEach((r)=>{if(!byService.has(r.serviceId))byService.set(r.serviceId,[]);byService.get(r.serviceId).push(r);});
    let monthlyFactor=1;if(getConsumptionMode()==='range'){try{const range=consumptionRangeValues(),days=Math.max(1,(new Date(`${range.end}T12:00:00`)-new Date(`${range.start}T12:00:00`))/86400000+1);monthlyFactor=30.44/days;}catch(_){monthlyFactor=1/Math.max(1,consumptionRangeMonthKeys().length);}}
    const total=number(data.total);
    return (data.services||[]).map((row)=>{
      const service=S.services.find((s)=>s.id===row.serviceId)||{};
      const monthlyEquivalent=number(row.amount)*monthlyFactor;
      const billing=number(service.monthly_billing);const limitPercent=number(service.budget_limit_percent||5);const billingShare=billing>0?monthlyEquivalent/billing*100:null;
      const rec=byService.get(row.serviceId)||[];const durables=rec.filter((r)=>r.durableRepeat).length;const semidurables=rec.filter((r)=>r.semiDurableRepeat).length;const highVolume=rec.filter((r)=>r.highVolume).length;const frequent=rec.filter((r)=>r.frequent).length;
      let score=0;const reasons=[];
      if(billingShare!=null){if(billingShare>7){score+=35;reasons.push(`consume ${formatPercent(billingShare)} de la facturación`);}else if(billingShare>limitPercent){score+=25;reasons.push(`supera límite ${formatPercent(limitPercent)}`);}else if(billingShare>=limitPercent*.8){score+=10;reasons.push('cerca del límite operativo');}}
      const variation=number(row.variation);if(row.variation!=null){if(variation>=60){score+=28;reasons.push(`gasto ${formatSignedPercent(variation)}`);}else if(variation>=30){score+=18;reasons.push(`gasto ${formatSignedPercent(variation)}`);}else if(variation>=15){score+=8;reasons.push(`gasto ${formatSignedPercent(variation)}`);}}
      if(durables){score+=Math.min(30,durables*15);reasons.push(`${durables} durable${durables===1?'':'s'} repetido${durables===1?'':'s'}`);}if(semidurables){score+=Math.min(14,semidurables*7);reasons.push(`${semidurables} semidurable${semidurables===1?'':'s'} repetido${semidurables===1?'':'s'}`);}if(highVolume){score+=Math.min(16,highVolume*8);reasons.push(`${highVolume} consumo${highVolume===1?'':'s'} de volumen alto`);}if(frequent){score+=Math.min(10,frequent*4);}
      if(total>0&&row.amount/total>=.15){score+=8;reasons.push('alta participación en gasto total');}
      score=Math.min(100,Math.round(score));const priority=score>=60?'high':score>=35?'medium':'normal';
      return {...row,score,priority,billing,billingShare,limitPercent,monthlyEquivalent,reasons,durables,semidurables,highVolume,frequent};
    }).sort((a,b)=>b.score-a.score||b.amount-a.amount);
  }

  function consumptionPriorityBadge(row) {
    const label=row.priority==='high'?'Alta':row.priority==='medium'?'Media':'Normal';return `<span class="consumption-priority-badge is-${ea(row.priority)}">${label}</span>`;
  }

  function renderConsumptionPriorities(data) {
    if(!E.consumptionPriorityBody)return;const rows=buildConsumptionServicePriorities(data);const high=rows.filter((r)=>r.priority==='high').length,medium=rows.filter((r)=>r.priority==='medium').length,normal=rows.filter((r)=>r.priority==='normal').length;
    E.consumptionPriorityPeriod.textContent=data.period;E.consumptionPriorityHigh.textContent=String(high);E.consumptionPriorityMedium.textContent=String(medium);E.consumptionPriorityNormal.textContent=String(normal);
    E.consumptionPriorityBody.innerHTML=rows.map((r,i)=>`<tr><td><span class="consumption-rank-number">${i+1}</span></td><td><strong>${eh(r.name)}</strong></td><td>${consumptionPriorityBadge(r)}</td><td><strong>${r.score}/100</strong></td><td>${eh(formatCurrency(r.amount))}</td><td>${r.billingShare==null?'<span class="text-secondary">Sin facturación</span>':`${formatPercent(r.billingShare)}<small class="d-block text-secondary">límite ${formatPercent(r.limitPercent)}</small>`}</td><td>${consumptionVariationBadge(r.variation)}</td><td><span class="consumption-priority-reasons">${eh(r.reasons.slice(0,3).join(' · ')||'Sin señales relevantes')}</span></td><td><button type="button" class="btn btn-sm btn-outline-primary" data-consumption-service-history="${ea(r.serviceId)}"><i class="bi bi-search me-1"></i>Analizar</button></td></tr>`).join('')||'<tr><td colspan="9" class="text-center text-secondary py-4">Sin servicios con consumo.</td></tr>';
  }

  function renderConsumptionFullRankings() {
    if(!E.consumptionFullServiceRankingBody||!E.consumptionFullProductRankingBody)return;
    const data=buildConsumptionFullRankings();const total=data.total||0;
    E.consumptionFullRankingPeriod.textContent=data.period;
    E.consumptionFullServiceRankingCount.textContent=`${data.services.length} servicios`;
    E.consumptionFullProductRankingCount.textContent=`${data.products.length} insumos`;
    E.consumptionServiceConcentration.innerHTML=consumptionMetricBars(data.services,'service',E.consumptionServiceChartMetric?.value||'amount');
    E.consumptionProductConcentration.innerHTML=consumptionMetricBars(data.products,'product',E.consumptionProductChartMetric?.value||'amount');
    const serviceCumulative=consumptionCumulativeShares(data.services,total);
    const productCumulative=consumptionCumulativeShares(data.products,total);
    E.consumptionFullServiceRankingBody.innerHTML=data.services.map((r,i)=>`<tr><td><span class="consumption-rank-number">${i+1}</span></td><td><strong>${eh(r.name)}</strong></td><td><strong>${eh(formatCurrency(r.amount))}</strong></td><td>${total>0?formatPercent(r.amount/total*100):'0%'}</td><td><strong>${formatPercent(serviceCumulative[i])}</strong></td><td>${formatQty(r.orders)}</td><td>${eh(formatCurrency(r.orders>0?r.amount/r.orders:0))}</td><td>${consumptionVariationBadge(r.variation)}</td><td><button type="button" class="btn btn-sm btn-outline-primary" data-consumption-service-history="${ea(r.serviceId)}"><i class="bi bi-graph-up me-1"></i>Analizar</button></td></tr>`).join('')||'<tr><td colspan="9" class="text-center text-secondary py-4">Sin servicios con consumo.</td></tr>';
    E.consumptionFullProductRankingBody.innerHTML=data.products.map((r,i)=>`<tr><td><span class="consumption-rank-number">${i+1}</span></td><td><strong>${eh(r.name)}</strong>${r.sku?`<small class="d-block text-secondary">SKU ${eh(r.sku)}</small>`:''}</td><td>${consumptionClassificationBadge(r)}</td><td>${formatQty(r.quantity)} ${eh(r.unit)}</td><td><strong>${eh(formatCurrency(r.amount))}</strong></td><td>${total>0?formatPercent(r.amount/total*100):'0%'}</td><td><strong>${formatPercent(productCumulative[i])}</strong></td><td>${formatQty(r.orders)}</td><td>${formatQty(r.serviceCount)}</td><td>${consumptionVariationBadge(r.variation)}</td><td>${consumptionVariationBadge(r.priceVariation)}</td><td><button type="button" class="btn btn-sm btn-outline-primary" data-consumption-product-history="${ea(r.materialKey)}" data-consumption-product-name="${ea(r.name)}"><i class="bi bi-graph-up me-1"></i>Evolución</button></td></tr>`).join('')||'<tr><td colspan="12" class="text-center text-secondary py-4">Sin insumos consumidos.</td></tr>';
    renderConsumptionManagementAnalysis(data);renderConsumptionPriorities(data);applyConsumptionAnalysisView();
  }

  function currentConsumptionRecurrences() {
    if (getConsumptionMode() === 'month') {
      const month = E.consumptionMonth.value || monthInputValue(new Date());
      return buildConsumptionIntelligence(month).recurrences || [];
    }
    const keys = consumptionRangeMonthKeys();
    const monthly = rangeMonthlyMap();
    const rows = [];
    S.consumptionRangeRows.forEach((row) => {
      const map = monthly.get(`${row.service_id}|${row.material_key}`) || new Map();
      const profile = consumptionRecurrenceProfile({
        serviceId: row.service_id, serviceName: row.service_name, materialKey: row.material_key,
        materialId: row.material_id, itemName: row.item_name, sku: row.item_sku,
        unit: row.unit || 'unidad'
      }, keys, (key) => map.get(key));
      if (profile) rows.push(profile);
    });
    return rows.sort((a,b)=>b.score-a.score||b.totalAmount-a.totalAmount);
  }

  function consumptionMonthlyEvolutionRows() {
    const map = new Map();
    const source = getConsumptionMode() === 'range' ? S.consumptionRangeMonthlyRows : S.consumptionAnalyticsRows;
    (source || []).forEach((row) => {
      const key = String(row.consumption_month || '').slice(0,7);
      if (!/^\d{4}-\d{2}$/.test(key)) return;
      if (!map.has(key)) map.set(key, { month:key, amount:0 });
      map.get(key).amount += number(row.amount);
    });
    return [...map.values()].sort((a,b)=>a.month.localeCompare(b.month));
  }

  function buildConsumptionManagementAnalysis(data = buildConsumptionFullRankings()) {
    const total=number(data.total),services=data.services||[],productsByAmount=[...(data.products||[])].sort((a,b)=>b.amount-a.amount),productsByQuantity=[...(data.products||[])].sort((a,b)=>b.quantity-a.quantity||b.amount-a.amount),productsByOrders=[...(data.products||[])].sort((a,b)=>b.orders-a.orders||b.amount-a.amount);
    const totalOrders=services.reduce((sum,row)=>sum+number(row.orders),0),top5ServicesAmount=services.slice(0,5).reduce((sum,row)=>sum+number(row.amount),0),top5ProductsAmount=productsByAmount.slice(0,5).reduce((sum,row)=>sum+number(row.amount),0),top5ServicesShare=total>0?top5ServicesAmount/total*100:0,top5ProductsShare=total>0?top5ProductsAmount/total*100:0;
    const recurrences=currentConsumptionRecurrences(),durable=recurrences.filter((r)=>r.durableRepeat),semidurable=recurrences.filter((r)=>r.semiDurableRepeat),highVolume=recurrences.filter((r)=>r.highVolume),frequent=recurrences.filter((r)=>r.frequent),priorities=buildConsumptionServicePriorities(data),highPriority=priorities.filter((r)=>r.priority==='high');
    const paretoServices=consumptionParetoCount(services,total,.8),paretoProducts=consumptionParetoCount(productsByAmount,total,.8);const findings=[];
    if(total<=0)findings.push({level:'info',title:'Sin consumo confirmado',detail:'No hay pedidos Entregados dentro del período y filtros elegidos.'});
    if(highPriority.length)findings.push({level:'danger',title:'Servicios prioritarios para auditoría',detail:`${highPriority.length} servicio${highPriority.length===1?'':'s'} presentan señales combinadas. Prioridad: ${highPriority.slice(0,3).map((r)=>`${r.name} (${r.score}/100)`).join(' · ')}.`});
    if(services[0]){
      const leader=consumptionConfirmedMonthlyService(services[0].serviceId,services[0].amount);
      const peakNote=leader.peak?` Su mes de mayor consumo confirmado fue ${monthLabel(leader.peak.month)} (${formatCurrency(leader.peak.amount)}).`:' El detalle mensual no está disponible o no concilia con el total; consultar el historial.';
      findings.push({level:'info',title:'Servicio con mayor gasto',detail:`${services[0].name} acumula ${formatCurrency(services[0].amount)} de pedidos ENTREGADOS en el período (${formatPercent(total>0?services[0].amount/total*100:0)} del gasto confirmado).${peakNote} No incluye pedidos pendientes.`});
    }
    if(paretoServices)findings.push({level:'normal',title:'Pareto de servicios',detail:`${paretoServices} de ${services.length} servicios alcanzan al menos el 80% del gasto. Ese grupo debería concentrar el control operativo.`});
    if(paretoProducts)findings.push({level:'normal',title:'Pareto de insumos',detail:`${paretoProducts} de ${productsByAmount.length} insumos alcanzan al menos el 80% del gasto. Son los productos con mayor impacto para negociación, dosificación y stock.`});
    if(productsByAmount[0])findings.push({level:'info',title:'Insumo de mayor impacto económico',detail:`${productsByAmount[0].name} suma ${formatCurrency(productsByAmount[0].amount)} y representa ${formatPercent(total>0?productsByAmount[0].amount/total*100:0)} del gasto.`});
    const priceIncreases=productsByAmount.filter((r)=>r.priceVariation!=null&&r.priceVariation>=10).sort((a,b)=>b.priceVariation-a.priceVariation);
    if(priceIncreases.length)findings.push({level:'warning',title:'Aumentos de precio efectivo',detail:`${priceIncreases.slice(0,3).map((r)=>`${r.name} (${formatSignedPercent(r.priceVariation)})`).join(' · ')} aumentaron su precio efectivo. Separar este efecto del aumento de cantidades antes de atribuir el desvío a consumo.`});
    if(productsByOrders[0])findings.push({level:'normal',title:'Insumo más recurrente en pedidos',detail:`${productsByOrders[0].name} aparece en ${formatQty(productsByOrders[0].orders)} pedidos y acumula ${formatQty(productsByOrders[0].quantity)} ${productsByOrders[0].unit}.`});
    if(durable.length)findings.push({level:'danger',title:'Posibles fugas en elementos durables',detail:`Hay ${durable.length} patrones de reposición reiterada de durables. Prioridad: ${durable.slice(0,3).map((r)=>`${r.serviceName} / ${r.itemName}`).join(' · ')}.`});
    if(semidurable.length)findings.push({level:'warning',title:'Semidurables con reposición reiterada',detail:`Hay ${semidurable.length} patrones de microfibras, rejillas, trapos u otros semidurables que merecen revisar vida útil y reposición.`});
    if(highVolume.length)findings.push({level:'warning',title:'Volumen recurrente elevado',detail:`Se detectaron ${highVolume.length} combinaciones servicio-insumo con cantidades reiteradamente altas. Revisar dosificación, frecuencia y stock físico.`});
    const growingServices=services.filter((r)=>r.variation!=null&&r.variation>=30).sort((a,b)=>b.variation-a.variation);if(growingServices.length)findings.push({level:'warning',title:'Servicios con aumento fuerte',detail:`${growingServices.slice(0,3).map((r)=>`${r.name} (${formatSignedPercent(r.variation)})`).join(' · ')} muestran crecimiento relevante frente a su referencia.`});
    if(!durable.length&&!highVolume.length&&!growingServices.length&&!highPriority.length&&total>0)findings.push({level:'normal',title:'Sin señales críticas por los umbrales actuales',detail:'No se observan reposiciones durables reiteradas, cantidades recurrentes altas ni saltos fuertes de gasto en el período seleccionado.'});
    return{period:data.period,total,totalOrders,avgOrder:totalOrders?total/totalOrders:0,services,productsByAmount,productsByQuantity,productsByOrders,top5ServicesShare,top5ProductsShare,recurrences,durable,semidurable,highVolume,frequent,findings,priorities,highPriority,paretoServices,paretoProducts,priceIncreases,topService:services[0]||null,topProduct:productsByAmount[0]||null,mostQuantity:productsByQuantity[0]||null,mostFrequent:productsByOrders[0]||null};
  }


  // Drill-down: los conteos Pareto se construyen con el mismo universo usado por el indicador.
  let consumptionAuditExport=[];
  function consumptionAuditMetric(label,value){return `<div><span>${eh(label)}</span><strong>${eh(String(value))}</strong></div>`;}
  function openConsumptionAudit(kind,serviceId='',itemName='') {
    if(!E.consumptionAuditModal)return;
    const a=buildConsumptionManagementAnalysis(),total=a.total;
    const svc=()=>a.services,prods=()=>a.productsByAmount;
    let rows=[],title=kind,description='',productMode=false;
    if(kind==='Pareto de servicios'){rows=svc().slice(0,a.paretoServices);description='Servicios ordenados por gasto descendente, hasta alcanzar al menos el 80% del gasto confirmado. Seleccioná un servicio para ver su detalle e historial.';}
    else if(kind==='Pareto de insumos'){rows=prods().slice(0,a.paretoProducts);productMode=true;description='Insumos ordenados por gasto descendente, hasta alcanzar al menos el 80% del gasto confirmado. Las cantidades conservan su unidad y no se suman entre unidades diferentes.';}
    else if(kind==='Servicios prioritarios para auditoría'){rows=a.highPriority;description='Servicios priorizados por combinación de presupuesto, variación y recurrencia. El puntaje no equivale a desperdicio comprobado.';}
    else if(kind==='Servicio con mayor gasto'){rows=svc().slice(0,1);description='Mayor gasto confirmado en el período. Ingresá al historial para inspeccionar su desglose mensual.';}
    else if(kind==='Insumo de mayor impacto económico'){rows=prods().slice(0,1);productMode=true;description='Insumo de mayor participación económica, con acceso a su consumo por servicio y por mes.';}
    else if(kind==='Aumentos de precio efectivo'){rows=a.priceIncreases;productMode=true;description='Variaciones en el precio unitario efectivo respecto de la referencia anterior. No atribuirlas a mayor consumo sin comprobar cantidades y precios.';}
    else if(kind==='Insumo más recurrente en pedidos'){rows=a.productsByOrders.slice(0,1);productMode=true;description='Insumo con mayor frecuencia de aparición en pedidos confirmados.';}
    else if(kind==='Posibles fugas en elementos durables'){rows=a.durable;productMode=true;description='Reposiciones reiteradas de elementos durables por servicio e insumo. Revisar roturas, pérdidas, vida útil y stock físico.';}
    else if(kind==='Semidurables con reposición reiterada'){rows=a.semidurable;productMode=true;description='Repeticiones por servicio e insumo que requieren evaluar reposición y vida útil.';}
    else if(kind==='Volumen recurrente elevado'){rows=a.highVolume;productMode=true;description='Combinaciones servicio-insumo con cantidades reiteradamente elevadas según los umbrales configurados.';}
    else if(kind==='Servicios con aumento fuerte'){rows=svc().filter(r=>r.variation!=null&&r.variation>=30).sort((x,y)=>y.variation-x.variation);description='Servicios con aumentos de al menos 30% frente a la referencia disponible. Analizá si hay estacionalidad, reposiciones extraordinarias o pedidos pendientes.';}
    else if(kind==='Alerta operativa'){
      const rec=a.recurrences.filter(r=>r.serviceId===serviceId&&(!itemName||r.itemName===itemName));
      if(rec.length){rows=rec;productMode=true;description='Detalle de la señal para este servicio y este insumo: se muestran meses activos, pedidos y cantidades confirmadas.';}
      else {rows=svc().filter(r=>r.serviceId===serviceId);description='Servicio asociado a la alerta. Abrí su historial para investigar pedidos y variaciones del período.';}
    }
    else if(kind==='Sin consumo confirmado'||kind==='Sin señales críticas por los umbrales actuales'){rows=[];description='No se encontraron registros de alerta con los filtros actuales. Podés modificar el período o seleccionar otro servicio.';}
    else {rows=svc();description='Exploración de los servicios y consumos confirmados detrás del diagnóstico.';}
    let cumulative=0;const list=rows.map((r,i)=>{
      const amount=number(r.amount??r.totalAmount),name=r.name||r.itemName||r.serviceName||'Registro',service=r.serviceId||'',materialKey=r.materialKey||'',unit=r.unit||'unidad';cumulative+=amount;
      const isRecurring=!!r.itemName;const isProduct=productMode&&!isRecurring;
      const row={rank:i+1,name,service:r.serviceName||r.name||'',amount,share:total>0?100*amount/total:0,cumulative:total>0?100*cumulative/total:0,quantity:number(r.quantity??r.totalQuantity),orders:number(r.orders??r.totalOrders),unit,months:r.activeMonths||'',variation:r.variation??r.priceVariation??null,score:r.score??null};
      const action=isRecurring?`<div class="d-flex gap-1 flex-wrap"><button class="btn btn-sm btn-outline-primary" data-consumption-product-history="${ea(materialKey)}" data-consumption-product-name="${ea(name)}" data-consumption-product-service="${ea(service)}">Insumo</button><button class="btn btn-sm btn-outline-secondary" data-consumption-service-history="${ea(service)}">Servicio</button></div>`:isProduct?`<button class="btn btn-sm btn-outline-primary" data-consumption-product-history="${ea(materialKey)}" data-consumption-product-name="${ea(name)}">Evolución</button>`:`<button class="btn btn-sm btn-outline-primary" data-consumption-service-history="${ea(service)}">Histórico</button>`;
      return {row,html:`<tr><td>${i+1}</td><td><strong>${eh(name)}</strong>${isRecurring?`<small class="d-block text-secondary">${eh(r.serviceName)}</small>`:r.sku?`<small class="d-block text-secondary">SKU ${eh(r.sku)}</small>`:''}</td><td class="text-end">${eh(formatCurrency(amount))}</td><td class="text-end">${formatPercent(row.share)}</td><td class="text-end">${formatPercent(row.cumulative)}</td><td>${isRecurring?`${formatQty(row.quantity)} ${eh(unit)} · ${formatQty(row.orders)} pedidos · ${row.months} meses`:(productMode?`${formatQty(row.quantity)} ${eh(unit)} · ${formatQty(row.orders)} pedidos`:`${formatQty(row.orders)} pedidos${row.variation!=null?` · ${formatSignedPercent(row.variation)}`:''}`)}</td><td>${action}</td></tr>`};
    });
    consumptionAuditExport=list.map(x=>x.row);
    E.consumptionAuditTitle.textContent=title;E.consumptionAuditPeriod.textContent=`${a.period} · ${E.consumptionServiceFilter?.selectedOptions?.[0]?.textContent||'Todos los servicios'}`;
    E.consumptionAuditDescription.textContent=description;
    E.consumptionAuditSummary.innerHTML=consumptionAuditMetric('Registros',rows.length)+consumptionAuditMetric('Gasto del grupo',formatCurrency(rows.reduce((acc,r)=>acc+number(r.amount??r.totalAmount),0)))+consumptionAuditMetric('Participación del gasto',formatPercent(total>0?rows.reduce((acc,r)=>acc+number(r.amount??r.totalAmount),0)/total*100:0))+consumptionAuditMetric('Gasto total del período',formatCurrency(total));
    E.consumptionAuditHead.innerHTML='<tr><th>#</th><th>Servicio / insumo</th><th class="text-end">Importe</th><th class="text-end">% total</th><th class="text-end">% acumulado</th><th>Magnitud / frecuencia</th><th>Detalle</th></tr>';
    E.consumptionAuditRows.innerHTML=list.map(x=>x.html).join('')||'<tr><td colspan="7" class="text-center text-secondary p-4">No hay registros para este hallazgo y los filtros actuales.</td></tr>';
    E.consumptionAuditCsv.disabled=!rows.length;
    M.consumptionAudit.show();
  }
  function exportConsumptionAuditCsv(){
    if(!consumptionAuditExport.length)return;
    const header=['#','Nombre','Servicio','Importe','Porcentaje total','Porcentaje acumulado','Cantidad','Unidad','Pedidos','Meses activos','Variacion','Score'];
    const values=consumptionAuditExport.map(r=>[r.rank,r.name,r.service,r.amount,r.share,r.cumulative,r.quantity,r.unit,r.orders,r.months,r.variation??'',r.score??'']);
    const csv='\ufeff'+[header,...values].map(line=>line.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(';')).join('\r\n');
    const link=document.createElement('a');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));link.href=url;link.download='CleanIt_Auditoria_Hallazgo.csv';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }

  function renderConsumptionManagementAnalysis(data) {
    if(!E.consumptionManagementAnalysis)return;const a=buildConsumptionManagementAnalysis(data);E.consumptionManagementPeriod.textContent=a.period;E.consumptionMgmtTop5Services.textContent=formatPercent(a.top5ServicesShare);E.consumptionMgmtTop5Products.textContent=formatPercent(a.top5ProductsShare);E.consumptionMgmtAvgOrder.textContent=formatCurrency(a.avgOrder);E.consumptionMgmtTopService.textContent=a.topService?.name||'—';E.consumptionMgmtTopServiceFoot.textContent=a.topService?`${formatCurrency(a.topService.amount)} · ${formatPercent(a.total>0?a.topService.amount/a.total*100:0)}`:'Sin datos';E.consumptionMgmtTopProduct.textContent=a.topProduct?.name||'—';E.consumptionMgmtTopProductFoot.textContent=a.topProduct?`${formatCurrency(a.topProduct.amount)} · ${formatQty(a.topProduct.quantity)} ${a.topProduct.unit}`:'Sin datos';E.consumptionMgmtRecurring.textContent=String(a.recurrences.length);E.consumptionMgmtRecurringFoot.textContent=`${a.durable.length} durables · ${a.semidurable.length} semidurables`;
    E.consumptionManagementFindings.innerHTML=a.findings.map((f)=>`<article class="consumption-management-finding is-${ea(f.level)}"><i class="bi ${f.level==='danger'?'bi-exclamation-octagon-fill':f.level==='warning'?'bi-exclamation-triangle-fill':f.level==='normal'?'bi-check-circle-fill':'bi-info-circle-fill'}"></i><div><strong>${eh(f.title)}</strong><p>${eh(f.detail)}</p><button type="button" class="btn btn-sm btn-outline-primary mt-2" data-consumption-audit="${ea(f.title)}"><i class="bi bi-search me-1"></i>Investigar hallazgo</button></div></article>`).join('');
    const quantity=a.mostQuantity?`${a.mostQuantity.name}: ${formatQty(a.mostQuantity.quantity)} ${a.mostQuantity.unit}`:'Sin datos',frequent=a.mostFrequent?`${a.mostFrequent.name}: ${formatQty(a.mostFrequent.orders)} pedidos`:'Sin datos';
    E.consumptionManagementQuantitative.innerHTML=`<div><span>Gasto total</span><strong>${eh(formatCurrency(a.total))}</strong></div><div><span>Pedidos entregados</span><strong>${formatQty(a.totalOrders)}</strong></div><div><span>Servicios activos</span><strong>${formatQty(a.services.length)}</strong></div><div><span>SKUs / productos</span><strong>${formatQty(a.productsByAmount.length)}</strong></div><button type="button" class="audit-metric-link" data-consumption-audit="Pareto de servicios"><span>Servicios para explicar 80% del gasto</span><strong>${a.paretoServices} de ${a.services.length}</strong><small>Explorar grupo</small></button><button type="button" class="audit-metric-link" data-consumption-audit="Pareto de insumos"><span>Insumos para explicar 80% del gasto</span><strong>${a.paretoProducts} de ${a.productsByAmount.length}</strong><small>Explorar grupo</small></button><div><span>Servicios prioridad alta</span><strong>${a.highPriority.length}</strong></div><div><span>Mayor cantidad de un insumo</span><strong>${eh(quantity)}</strong></div><div><span>Mayor frecuencia</span><strong>${eh(frequent)}</strong></div>`;
  }


  function initializeConsumptionAnalyticsStudio() {
    if (!E.consumptionStudioPeriod) return;
    const now=new Date();
    E.consumptionStudioPeriod.value='12';
    E.consumptionStudioEnd.value=dateInputValue(now);
    E.consumptionStudioStart.value=dateInputValue(new Date(now.getFullYear(),now.getMonth()-11,1));
    updateConsumptionStudioPeriodControls();
  }

  function handleConsumptionStudioPeriodChange() {
    updateConsumptionStudioPeriodControls();
    if(E.consumptionStudioPeriod.value!=='custom') loadConsumptionAnalyticsStudio(true);
  }

  function updateConsumptionStudioPeriodControls() {
    const custom=E.consumptionStudioPeriod?.value==='custom';
    E.consumptionStudioCustomStartWrap?.classList.toggle('d-none',!custom);
    E.consumptionStudioCustomEndWrap?.classList.toggle('d-none',!custom);
  }

  function consumptionStudioDateRange() {
    const preset=E.consumptionStudioPeriod?.value||'12';
    if(preset==='custom'){
      const start=E.consumptionStudioStart?.value,end=E.consumptionStudioEnd?.value;
      if(!start||!end) throw new Error('Seleccioná fecha desde y hasta para el análisis visual.');
      if(start>end) throw new Error('La fecha Desde no puede ser posterior a Hasta.');
      const a=new Date(`${start}T12:00:00`),b=new Date(`${end}T12:00:00`);
      const months=(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth()+1;
      if(months>60) throw new Error('El tablero visual admite hasta 60 meses por consulta para mantener una lectura clara.');
      return {start,end,label:`${new Intl.DateTimeFormat('es-AR',{dateStyle:'medium'}).format(a)} → ${new Intl.DateTimeFormat('es-AR',{dateStyle:'medium'}).format(b)}`};
    }
    const months=Math.max(1,Math.min(60,number(preset)||12));
    const end=new Date();const start=new Date(end.getFullYear(),end.getMonth()-months+1,1);
    return {start:dateInputValue(start),end:dateInputValue(end),label:`Últimos ${months} meses`};
  }

  function syncConsumptionStudioServiceOptions() {
    if(!E.consumptionStudioService)return;
    const current=E.consumptionStudioService.value||'';
    E.consumptionStudioService.innerHTML='<option value="">Todos los servicios</option>'+S.services.slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es')).map((s)=>`<option value="${ea(s.id)}">${eh(s.name)}</option>`).join('');
    if(current&&S.services.some((s)=>s.id===current))E.consumptionStudioService.value=current;
  }

  function syncConsumptionStudioMaterialOptions(preferredKey='', preferredName='') {
    if(!E.consumptionStudioMaterial)return;
    const current=preferredKey||E.consumptionStudioMaterial.value||'';
    const map=new Map();
    (S.consumptionStudioRows||[]).forEach((r)=>{const key=consumptionMaterialIdentity(r);if(!map.has(key))map.set(key,{key,name:r.item_name||'Insumo',sku:r.item_sku||'',unit:r.unit||'unidad',materialId:r.material_id||null});});
    if(!map.size)S.materials.forEach((m)=>map.set(`material:${m.id}`,{key:`material:${m.id}`,name:m.name||'Insumo',sku:m.sku||'',unit:m.unit||'unidad',materialId:m.id}));
    const rows=[...map.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'es'));
    E.consumptionStudioMaterial.innerHTML='<option value="">Todos los insumos</option>'+rows.map((r)=>`<option value="${ea(r.key)}">${eh(r.name)}${r.sku?` · ${eh(r.sku)}`:''}</option>`).join('');
    if(current&&map.has(current))E.consumptionStudioMaterial.value=current;
    else if(preferredName){const target=rows.find((r)=>normalize(r.name)===normalize(preferredName)||normalize(r.name).includes(normalize(preferredName)));if(target)E.consumptionStudioMaterial.value=target.key;}
  }


  function consumptionStudioAvailableMaterials() {
    const map=new Map();
    (S.consumptionStudioRows||[]).forEach((r)=>{const key=consumptionMaterialIdentity(r);if(!map.has(key))map.set(key,{key,name:r.item_name||'Insumo',sku:r.item_sku||'',unit:r.unit||'unidad'});});
    if(!map.size)(S.materials||[]).forEach((m)=>map.set(`material:${m.id}`,{key:`material:${m.id}`,name:m.name||'Insumo',sku:m.sku||'',unit:m.unit||'unidad'}));
    return [...map.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'es'));
  }

  function initializeConsumptionStudioCustomSelection(force=false) {
    if(S.consumptionStudioCustomInitialized&&!force)return;
    S.consumptionStudioCustomServices=new Set((S.services||[]).map((x)=>x.id));
    S.consumptionStudioCustomMaterials=new Set(consumptionStudioAvailableMaterials().map((x)=>x.key));
    S.consumptionStudioCustomInitialized=true;
  }

  function reconcileConsumptionStudioCustomSelection() {
    if(!S.consumptionStudioCustomInitialized)return;
    const serviceIds=new Set((S.services||[]).map((x)=>x.id));
    const materialKeys=new Set(consumptionStudioAvailableMaterials().map((x)=>x.key));
    S.consumptionStudioCustomServices=new Set([...S.consumptionStudioCustomServices].filter((x)=>serviceIds.has(x)));
    S.consumptionStudioCustomMaterials=new Set([...S.consumptionStudioCustomMaterials].filter((x)=>materialKeys.has(x)));
  }

  function handleConsumptionStudioSeriesModeChange() {
    const mode=E.consumptionStudioTopN?.value||'10';
    if(mode==='custom'){
      initializeConsumptionStudioCustomSelection(false);
      E.consumptionStudioCustomPicker?.classList.remove('d-none');
      renderConsumptionStudioCustomPicker();
    }else E.consumptionStudioCustomPicker?.classList.add('d-none');
    renderConsumptionAnalyticsStudio();
  }

  function renderConsumptionStudioCustomPicker() {
    if(!E.consumptionStudioCustomPicker)return;
    if((E.consumptionStudioTopN?.value||'10')!=='custom'){E.consumptionStudioCustomPicker.classList.add('d-none');return;}
    initializeConsumptionStudioCustomSelection(false);reconcileConsumptionStudioCustomSelection();
    const serviceSearch=normalize(E.consumptionStudioServiceSearch?.value||'');
    const materialSearch=normalize(E.consumptionStudioMaterialSearch?.value||'');
    const services=(S.services||[]).slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'es')).filter((x)=>!serviceSearch||normalize(x.name||'').includes(serviceSearch));
    const materials=consumptionStudioAvailableMaterials().filter((x)=>!materialSearch||normalize(`${x.name} ${x.sku||''}`).includes(materialSearch));
    if(E.consumptionStudioCustomServiceCount)E.consumptionStudioCustomServiceCount.textContent=`${S.consumptionStudioCustomServices.size} seleccionados`;
    if(E.consumptionStudioCustomMaterialCount)E.consumptionStudioCustomMaterialCount.textContent=`${S.consumptionStudioCustomMaterials.size} seleccionados`;
    E.consumptionStudioServicePicker.innerHTML=services.map((x)=>`<label class="consumption-studio-picker-option"><input type="checkbox" data-studio-custom-service="${ea(x.id)}" ${S.consumptionStudioCustomServices.has(x.id)?'checked':''}><span>${eh(x.name||'Servicio')}</span></label>`).join('')||'<div class="consumption-studio-picker-empty">Sin servicios para este filtro.</div>';
    E.consumptionStudioMaterialPicker.innerHTML=materials.map((x)=>`<label class="consumption-studio-picker-option"><input type="checkbox" data-studio-custom-material="${ea(x.key)}" ${S.consumptionStudioCustomMaterials.has(x.key)?'checked':''}><span>${eh(x.name)}${x.sku?`<small>${eh(x.sku)}</small>`:''}</span></label>`).join('')||'<div class="consumption-studio-picker-empty">Sin insumos para este filtro.</div>';
  }

  function handleConsumptionStudioCustomPickerClick(event) {
    const btn=event.target.closest('[data-studio-select-action]');
    if(!btn)return;
    const action=btn.dataset.studioSelectAction;
    if(action==='services-all')S.consumptionStudioCustomServices=new Set((S.services||[]).map((x)=>x.id));
    if(action==='services-none')S.consumptionStudioCustomServices=new Set();
    if(action==='materials-all')S.consumptionStudioCustomMaterials=new Set(consumptionStudioAvailableMaterials().map((x)=>x.key));
    if(action==='materials-none')S.consumptionStudioCustomMaterials=new Set();
    renderConsumptionStudioCustomPicker();renderConsumptionAnalyticsStudio();
  }

  function handleConsumptionStudioCustomPickerChange(event) {
    const service=event.target.closest('[data-studio-custom-service]');
    const material=event.target.closest('[data-studio-custom-material]');
    if(service){const id=service.dataset.studioCustomService;if(service.checked)S.consumptionStudioCustomServices.add(id);else S.consumptionStudioCustomServices.delete(id);}
    if(material){const key=material.dataset.studioCustomMaterial;if(material.checked)S.consumptionStudioCustomMaterials.add(key);else S.consumptionStudioCustomMaterials.delete(key);}
    if(!service&&!material)return;
    if(E.consumptionStudioCustomServiceCount)E.consumptionStudioCustomServiceCount.textContent=`${S.consumptionStudioCustomServices.size} seleccionados`;
    if(E.consumptionStudioCustomMaterialCount)E.consumptionStudioCustomMaterialCount.textContent=`${S.consumptionStudioCustomMaterials.size} seleccionados`;
    renderConsumptionAnalyticsStudio();
  }

  async function loadConsumptionAnalyticsStudio(force=false) {
    if(!isFullAdmin()||!E.consumptionAnalyticsStudioSection||S.consumptionStudioLoading)return;
    let range;
    try{range=consumptionStudioDateRange();}catch(error){E.consumptionStudioError.textContent=error.message;E.consumptionStudioError.classList.remove('d-none');return;}
    const key=`${range.start}|${range.end}`;
    if(!force&&S.consumptionStudioLoadedKey===key){renderConsumptionAnalyticsStudio();return;}
    S.consumptionStudioLoading=true;E.consumptionStudioError.classList.add('d-none');E.consumptionStudioError.textContent='';E.consumptionStudioNotice.classList.add('d-none');E.consumptionStudioLoading.classList.remove('d-none');buttonBusy(E.consumptionStudioApplyButton,true,'Cargando...');
    try{
      const startDate=new Date(`${range.start}T12:00:00`),endDate=new Date(`${range.end}T12:00:00`);
      const requestedMonths=Math.max(1,Math.min(60,(endDate.getFullYear()-startDate.getFullYear())*12+endDate.getMonth()-startDate.getMonth()+1));
      const untilMonth=`${range.end.slice(0,7)}-01`;

      // Fuente principal: las mismas RPC estables que ya alimentan el módulo normal de Consumos.
      // range_bundle se consulta en paralelo solamente para enriquecer conteos exactos por servicio.
      const [analyticsResult,overviewResult,bundleResult]=await Promise.all([
        S.sb.rpc('admin_consumption_analytics',{p_until_month:untilMonth,p_months:requestedMonths,p_service_id:null}),
        S.sb.rpc('admin_consumption_overview',{p_from_date:range.start,p_to_date:range.end,p_service_id:null}),
        S.sb.rpc('admin_consumption_range_bundle',{p_from_date:range.start,p_to_date:range.end,p_service_id:null})
      ]);

      let monthlyRows=[];
      let monthlyServiceRows=[];
      let monthlyTotalRows=[];
      let source='';
      const bundle=(!bundleResult.error&&bundleResult.data&&typeof bundleResult.data==='object')?bundleResult.data:{};
      const bundleMonthly=Array.isArray(bundle.monthly)?bundle.monthly:[];
      const analyticsRows=!analyticsResult.error&&Array.isArray(analyticsResult.data)?analyticsResult.data:[];

      // range_bundle devuelve el histórico dentro de un único JSON y no queda truncado por
      // el límite habitual de 1.000 filas de PostgREST. Por eso es la fuente preferida
      // siempre que esté disponible. admin_consumption_analytics queda como fallback.
      const exactCustom=E.consumptionStudioPeriod?.value==='custom';
      if(bundleMonthly.length){monthlyRows=bundleMonthly;source=exactCustom?'rango exacto':'histórico mensual completo';}
      else if(analyticsRows.length){monthlyRows=analyticsRows;source=analyticsRows.length>=1000?'histórico mensual (límite 1.000 filas)':'histórico mensual';}
      else if(Array.isArray(S.consumptionAnalyticsRows)&&S.consumptionAnalyticsRows.length){
        monthlyRows=S.consumptionAnalyticsRows;source='caché del análisis de consumos';
      }

      if(Array.isArray(bundle.monthly_services)&&bundle.monthly_services.length){
        monthlyServiceRows=bundle.monthly_services;
      }else{
        // Fallback seguro para gasto por servicio. No inventamos pedidos: solo consolidamos monto/productos.
        const serviceMap=new Map();
        monthlyRows.forEach((r)=>{
          const month=String(r.consumption_month||'').slice(0,7);if(!/^\d{4}-\d{2}$/.test(month))return;
          const k=`${r.service_id}|${month}`;
          if(!serviceMap.has(k))serviceMap.set(k,{service_id:r.service_id,service_name:r.service_name||'Servicio',consumption_month:`${month}-01`,amount:0,orders:null,products:0,_products:new Set()});
          const x=serviceMap.get(k);x.amount+=number(r.amount);x._products.add(consumptionMaterialIdentity(r));
        });
        monthlyServiceRows=[...serviceMap.values()].map((x)=>({...x,products:x._products.size,_products:undefined}));
      }

      if(!overviewResult.error&&Array.isArray(overviewResult.data)&&overviewResult.data.length){
        monthlyTotalRows=overviewResult.data;
      }else if(Array.isArray(bundle.monthly_total)&&bundle.monthly_total.length){
        monthlyTotalRows=bundle.monthly_total;
      }else{
        const totalMap=new Map();
        monthlyRows.forEach((r)=>{
          const month=String(r.consumption_month||'').slice(0,7);if(!/^\d{4}-\d{2}$/.test(month))return;
          if(!totalMap.has(month))totalMap.set(month,{consumption_month:`${month}-01`,amount:0,orders:null,products:0,services:0,_products:new Set(),_services:new Set()});
          const x=totalMap.get(month);x.amount+=number(r.amount);x._products.add(consumptionMaterialIdentity(r));x._services.add(r.service_id);
        });
        monthlyTotalRows=[...totalMap.values()].map((x)=>({...x,products:x._products.size,services:x._services.size,_products:undefined,_services:undefined}));
      }

      const allowedMonths=new Set(consumptionStudioMonthKeys());
      monthlyRows=monthlyRows.filter((r)=>allowedMonths.has(String(r.consumption_month||'').slice(0,7)));
      monthlyServiceRows=monthlyServiceRows.filter((r)=>allowedMonths.has(String(r.consumption_month||'').slice(0,7)));
      monthlyTotalRows=monthlyTotalRows.filter((r)=>allowedMonths.has(String(r.consumption_month||'').slice(0,7)));

      S.consumptionStudioRows=monthlyRows;
      S.consumptionStudioServiceRows=monthlyServiceRows;
      S.consumptionStudioTotalRows=monthlyTotalRows;
      S.consumptionStudioLoadedKey=key;
      syncConsumptionStudioServiceOptions();syncConsumptionStudioMaterialOptions();reconcileConsumptionStudioCustomSelection();if((E.consumptionStudioTopN?.value||'')==='custom')renderConsumptionStudioCustomPicker();

      if(!monthlyRows.length){
        const errors=[analyticsResult.error,bundleResult.error,overviewResult.error].filter(Boolean).map((e)=>String(e.message||e.details||e.code||'Error')).join(' · ');
        E.consumptionStudioNotice.innerHTML=`<strong>Sin datos recibidos.</strong> El tablero consultó las fuentes disponibles pero no obtuvo consumos para ${eh(range.label)}.${errors?`<br><small>${eh(errors)}</small>`:''}`;
        E.consumptionStudioNotice.classList.remove('d-none');
      }else if(monthlyServiceRows.some((r)=>r.orders==null)){
        E.consumptionStudioNotice.innerHTML=`<strong>Analytics Studio activo.</strong> Fuente: ${eh(source||'consumos')}. Gasto, cantidades y precios están disponibles. El conteo exacto de pedidos por servicio se mostrará solo cuando Supabase entregue ese agregado; el total general de pedidos sigue siendo exacto.`;
        E.consumptionStudioNotice.classList.remove('d-none');
      }else{
        E.consumptionStudioNotice.innerHTML=`<strong>Analytics Studio activo.</strong> Fuente: ${eh(source||'consumos')} · ${monthlyRows.length.toLocaleString('es-AR')} registros mensuales analizados.`;
        E.consumptionStudioNotice.classList.remove('d-none');
      }
      // IMPORTANTE: el render no debe ejecutarse con la bandera de carga activa.
      // Antes esta llamada quedaba descartada por el guard de renderConsumptionAnalyticsStudio(),
      // dejando KPIs en "—" y 0 series aun cuando Supabase ya había devuelto datos.
      S.consumptionStudioLoading=false;
      renderConsumptionAnalyticsStudio();
    }catch(error){
      console.error(error);
      // Último fallback: reutiliza el histórico ya cargado por el módulo general si existe.
      if(Array.isArray(S.consumptionAnalyticsRows)&&S.consumptionAnalyticsRows.length){
        const allowedMonths=new Set(consumptionStudioMonthKeys());
        S.consumptionStudioRows=S.consumptionAnalyticsRows.filter((r)=>allowedMonths.has(String(r.consumption_month||'').slice(0,7)));
        S.consumptionStudioServiceRows=[];S.consumptionStudioTotalRows=[];S.consumptionStudioLoadedKey=key;
        syncConsumptionStudioServiceOptions();syncConsumptionStudioMaterialOptions();reconcileConsumptionStudioCustomSelection();if((E.consumptionStudioTopN?.value||'')==='custom')renderConsumptionStudioCustomPicker();
        E.consumptionStudioNotice.innerHTML='<strong>Modo de respaldo activo.</strong> Analytics Studio está utilizando el histórico que ya cargó el módulo de Consumos. Gasto, cantidades y precios continúan disponibles.';
        E.consumptionStudioNotice.classList.remove('d-none');
        S.consumptionStudioLoading=false;
        renderConsumptionAnalyticsStudio();
      }else{
        E.consumptionStudioError.textContent=consumptionErrorMessage(error);E.consumptionStudioError.classList.remove('d-none');
      }
    }finally{S.consumptionStudioLoading=false;E.consumptionStudioLoading.classList.add('d-none');buttonBusy(E.consumptionStudioApplyButton,false);}
  }

  function resetConsumptionAnalyticsStudio() {
    E.consumptionStudioPeriod.value='12';E.consumptionStudioService.value='';E.consumptionStudioMaterial.value='';E.consumptionStudioClassification.value='all';E.consumptionStudioMetric.value='amount';E.consumptionStudioBreakdown.value='auto';E.consumptionStudioScale.value='absolute';E.consumptionStudioTopN.value='10';if(E.consumptionStudioProjectionToggle)E.consumptionStudioProjectionToggle.checked=false;if(E.consumptionStudioBudgetStatusFilter)E.consumptionStudioBudgetStatusFilter.value='all';S.consumptionStudioCustomServices=new Set();S.consumptionStudioCustomMaterials=new Set();S.consumptionStudioCustomInitialized=false;E.consumptionStudioCustomPicker?.classList.add('d-none');if(E.consumptionStudioServiceSearch)E.consumptionStudioServiceSearch.value='';if(E.consumptionStudioMaterialSearch)E.consumptionStudioMaterialSearch.value='';updateConsumptionStudioPeriodControls();S.consumptionStudioLoadedKey='';loadConsumptionAnalyticsStudio(true);
  }

  async function openConsumptionAnalyticsStudio(serviceId='',materialKey='',itemName='') {
    if(E.consumptionAnalysisView){E.consumptionAnalysisView.value='visual';applyConsumptionAnalysisView();}
    syncConsumptionStudioServiceOptions();
    if(serviceId&&S.services.some((s)=>s.id===serviceId))E.consumptionStudioService.value=serviceId;
    if(!S.consumptionStudioLoadedKey)await loadConsumptionAnalyticsStudio(false);
    syncConsumptionStudioMaterialOptions(materialKey,itemName);
    if(materialKey&&[...E.consumptionStudioMaterial.options].some((o)=>o.value===materialKey))E.consumptionStudioMaterial.value=materialKey;
    else if(itemName){const option=[...E.consumptionStudioMaterial.options].find((o)=>normalize(o.textContent).includes(normalize(itemName)));if(option)E.consumptionStudioMaterial.value=option.value;}
    E.consumptionStudioMetric.value='quantity';E.consumptionStudioBreakdown.value=serviceId?'product':'auto';renderConsumptionAnalyticsStudio();
    E.consumptionAnalyticsStudioSection.scrollIntoView({behavior:'smooth',block:'start'});
  }

  function consumptionStudioMonthKeys() {
    let range;try{range=consumptionStudioDateRange();}catch{return[];}
    const a=new Date(`${range.start}T12:00:00`),b=new Date(`${range.end}T12:00:00`),keys=[];let y=a.getFullYear(),m=a.getMonth();
    while(y<b.getFullYear()||(y===b.getFullYear()&&m<=b.getMonth())){keys.push(`${y}-${String(m+1).padStart(2,'0')}`);m+=1;if(m>11){m=0;y+=1;}}
    return keys;
  }

  function consumptionStudioResolvedBreakdown(metric,serviceId,materialKey) {
    let value=E.consumptionStudioBreakdown?.value||'auto';
    if(value==='auto'){
      if(materialKey&&!serviceId)value='service';
      else if(serviceId&&!materialKey)value='product';
      else if(materialKey&&serviceId)value='total';
      else value=(metric==='quantity'||metric==='price')?'product':'service';
    }
    if((metric==='quantity'||metric==='price')&&!materialKey)value='product';
    // Si no hay conteo exacto de pedidos por servicio, el total consolidado sigue siendo exacto.
    if(metric==='orders'&&!serviceId&&value==='service'&&!(S.consumptionStudioServiceRows||[]).some((r)=>r.orders!=null))value='total';
    return value;
  }

  function consumptionStudioFilteredRows() {
    const serviceId=E.consumptionStudioService?.value||'',materialKey=E.consumptionStudioMaterial?.value||'',classification=E.consumptionStudioClassification?.value||'all',seriesMode=E.consumptionStudioTopN?.value||'10',custom=seriesMode==='custom';
    return (S.consumptionStudioRows||[]).filter((r)=>{
      if(serviceId&&r.service_id!==serviceId)return false;
      const key=consumptionMaterialIdentity(r);if(materialKey&&key!==materialKey)return false;
      if(custom&&!S.consumptionStudioCustomServices.has(r.service_id))return false;
      if(custom&&!S.consumptionStudioCustomMaterials.has(key))return false;
      if(classification!=='all'&&consumptionItemClassification({materialId:r.material_id,itemName:r.item_name}).key!==classification)return false;
      return true;
    });
  }

  function consumptionStudioBudgetBadge(status) {
    const cls=status==='sobre_7'?'danger':status==='sobre_limite'?'warning':status==='dentro'?'success':'secondary';
    return `<span class="badge text-bg-${cls}">${eh(budgetStatusText(status))}</span>`;
  }

  function consumptionStudioProjectionEnabled() {
    return Boolean(E.consumptionStudioProjectionToggle?.checked);
  }

  function consumptionStudioOrderInSelectedServices(order) {
    const serviceId=E.consumptionStudioService?.value||'',seriesMode=E.consumptionStudioTopN?.value||'10';
    if(serviceId&&order.service_id!==serviceId)return false;
    if(seriesMode==='custom'&&!S.consumptionStudioCustomServices.has(order.service_id))return false;
    return true;
  }

  function consumptionStudioOpenOrders() {
    const months=new Set(consumptionStudioMonthKeys());
    return (S.orders||[]).filter((order)=>{
      if(!['pendiente','preparacion','enviado'].includes(order.status))return false;
      if(!consumptionStudioOrderInSelectedServices(order))return false;
      const month=String(order.created_at||'').slice(0,7);
      return months.has(month);
    });
  }

  // Fuente monetaria canónica: orders.total_amount (mismo importe del detalle del pedido).
  // El desglose por ítem solo se usa para cantidades y distribución por producto;
  // se prorratea sobre el total real para respetar descuentos/redondeos.
  function consumptionStudioProjectionRows() {
    const open=consumptionStudioOpenOrders(),materialKey=E.consumptionStudioMaterial?.value||'',classification=E.consumptionStudioClassification?.value||'all',seriesMode=E.consumptionStudioTopN?.value||'10',custom=seriesMode==='custom';
    const itemsByOrder=new Map();
    (S.orderItems||[]).forEach((item)=>{if(!itemsByOrder.has(item.order_id))itemsByOrder.set(item.order_id,[]);itemsByOrder.get(item.order_id).push(item);});
    const rows=[];
    open.forEach((order)=>{
      const service=serviceById(order.service_id),items=itemsByOrder.get(order.id)||[];
      const gross=items.reduce((sum,item)=>sum+Math.max(0,number(item.line_total)||roundMoney(number(item.quantity)*number(item.unit_price))),0);
      // Sin ítems: mantenemos igualmente el monto del pedido en la serie del servicio.
      const source=items.length?items:[{item_name:'Sin detalle de insumos',quantity:0,unit:'unidad',material_id:null,line_total:0}];
      source.forEach((item,index)=>{
        const raw=Math.max(0,number(item.line_total)||roundMoney(number(item.quantity)*number(item.unit_price)));
        const amount=gross>0?number(order.total_amount)*raw/gross:(index===0?number(order.total_amount):0);
        const row={consumption_month:`${String(order.created_at||'').slice(0,7)}-01`,service_id:order.service_id,service_name:service?.name||'Servicio',material_id:item.material_id||null,item_name:item.item_name||item.custom_name||'Insumo',item_sku:item.item_sku||item.sku||'',unit:item.unit||'unidad',quantity:number(item.quantity),amount,orders:1,order_id:order.id,order_code:order.order_code,status:order.status};
        const key=consumptionMaterialIdentity(row);
        if(materialKey&&key!==materialKey)return;
        if(custom&&!S.consumptionStudioCustomMaterials.has(key))return;
        if(classification!=='all'&&consumptionItemClassification({materialId:row.material_id,itemName:row.item_name}).key!==classification)return;
        rows.push(row);
      });
    });
    return rows;
  }

  function buildConsumptionStudioProjectionSeries(data) {
    const {metric,breakdown,months}=data,rows=consumptionStudioProjectionRows(),map=new Map();
    const ensure=(key,label,meta={})=>{if(!map.has(key))map.set(key,{key,label,meta,months:new Map(months.map((m)=>[m,{amount:0,quantity:0,orderIds:new Set()}]))});return map.get(key);};
    rows.forEach((r)=>{const month=String(r.consumption_month||'').slice(0,7);if(!months.includes(month))return;let key,label,meta;
      if(breakdown==='service'){key=`service:${r.service_id}`;label=r.service_name||'Servicio';meta={type:'service',serviceId:r.service_id};}
      else if(breakdown==='total'){key='total';label=E.consumptionStudioMaterial?.value?(r.item_name||'Insumo'):'Total consolidado';meta={type:'total'};}
      else {const mk=consumptionMaterialIdentity(r);key=`product:${mk}`;label=r.item_name||'Insumo';meta={type:'product',materialKey:mk,unit:r.unit||'unidad',materialId:r.material_id||null};}
      const bucket=ensure(key,label,meta).months.get(month);bucket.amount+=number(r.amount);bucket.quantity+=number(r.quantity);bucket.orderIds.add(r.order_id);
    });
    // V10: las vistas monetarias de SERVICIO y TOTAL se calculan SIEMPRE
    // con los importes de cabecera, no con renglones sujetos a selección
    // personalizada (Top N / custom). Un filtro explícito por insumo o
    // clasificación sí cambia el universo y usa el desglose proporcional.
    const hasProductFilter=Boolean(E.consumptionStudioMaterial?.value)||(E.consumptionStudioClassification?.value||'all')!=='all';
    if(!hasProductFilter&&(breakdown==='service'||breakdown==='total')){
      const orders=consumptionStudioOpenOrders();
      // Reemplazar las sumas de líneas por el total de pedidos exacto en
      // cada grupo, incluyendo pedidos cuyos artículos estén fuera del Top N.
      map.forEach((entry)=>entry.months.forEach((bucket)=>{bucket.amount=0;bucket.orderIds.clear();}));
      orders.forEach((o)=>{
        const month=String(o.created_at||'').slice(0,7);if(!months.includes(month))return;
        const key=breakdown==='total'?'total':`service:${o.service_id}`;
        const bucket=ensure(key,breakdown==='total'?'Total consolidado':(serviceById(o.service_id)?.name||'Servicio'),{type:breakdown,serviceId:breakdown==='service'?o.service_id:null}).months.get(month);
        bucket.amount+=number(o.total_amount);
        bucket.orderIds.add(o.id);
      });
    }
    const byKey=new Map();
    [...map.values()].forEach((entry)=>{const values=months.map((m)=>{const b=entry.months.get(m),orders=b?.orderIds?.size||0;return metric.key==='price'?(number(b?.quantity)>0?number(b?.amount)/number(b?.quantity):0):(metric.key==='orders'?orders:number(b?.[metric.key]));});byKey.set(entry.key,{...entry,values});});
    return{rows,byKey,orders:consumptionStudioOpenOrders()};
  }

  function consumptionStudioBudgetOrders() {
    const months=new Set(consumptionStudioMonthKeys()),includeOpen=consumptionStudioProjectionEnabled();
    return (S.orders||[]).filter((order)=>{
      if(order.status==='cancelado')return false;
      if(order.status!=='entregado'&&!includeOpen)return false;
      if(order.status!=='entregado'&&!['pendiente','preparacion','enviado'].includes(order.status))return false;
      if(!consumptionStudioOrderInSelectedServices(order))return false;
      return months.has(String(order.created_at||'').slice(0,7));
    }).map((order)=>{const service=serviceById(order.service_id),metrics=orderBudgetMetrics(order);return{order,service,metrics,month:String(order.created_at||'').slice(0,7),projected:order.status!=='entregado'};});
  }

  function renderConsumptionStudioProjectionSummary(data) {
    if(!E.consumptionStudioProjectionSummary)return;
    if(!consumptionStudioProjectionEnabled()){E.consumptionStudioProjectionSummary.innerHTML='<span>Proyección desactivada · se muestran únicamente consumos confirmados como Entregados.</span>';return;}
    const projection=buildConsumptionStudioProjectionSeries(data),orders=projection.orders,total=orders.reduce((a,o)=>a+number(o.total_amount),0),byStatus={pendiente:0,preparacion:0,enviado:0};orders.forEach((o)=>{if(byStatus[o.status]!=null)byStatus[o.status]+=1;});
    E.consumptionStudioProjectionSummary.innerHTML=`<strong>${orders.length} pedidos abiertos · ${eh(formatCurrency(total))}</strong><span>${byStatus.pendiente} pendientes · ${byStatus.preparacion} en preparación · ${byStatus.enviado} enviados. La línea punteada muestra confirmado + proyectado.</span>`;
  }

  function renderConsumptionStudioBudgetControl() {
    if(!E.consumptionStudioBudgetControl)return;
    const rows=consumptionStudioBudgetOrders(),filter=E.consumptionStudioBudgetStatusFilter?.value||'all',counts={dentro:0,sobre_limite:0,sobre_7:0,sin_configurar:0};rows.forEach((r)=>{counts[r.metrics.status]=(counts[r.metrics.status]||0)+1;});
    E.consumptionStudioBudgetWithin.textContent=counts.dentro||0;E.consumptionStudioBudgetOverLimit.textContent=counts.sobre_limite||0;E.consumptionStudioBudgetOverSeven.textContent=counts.sobre_7||0;E.consumptionStudioBudgetUnconfigured.textContent=counts.sin_configurar||0;
    const open=rows.filter((r)=>r.projected).length;E.consumptionStudioBudgetWithinFoot.textContent=consumptionStudioProjectionEnabled()?`${open} abiertos incluidos en el período`:'Solo pedidos entregados';E.consumptionStudioBudgetOverLimitFoot.textContent=counts.sobre_limite?`${formatPercent(counts.sobre_limite/Math.max(1,rows.length)*100)} del total`:'Sin excesos';E.consumptionStudioBudgetOverSevenFoot.textContent=counts.sobre_7?`${formatPercent(counts.sobre_7/Math.max(1,rows.length)*100)} del total`:'Sin excesos críticos';
    const svcMap=new Map();rows.forEach((r)=>{const id=r.order.service_id;if(!svcMap.has(id))svcMap.set(id,{id,name:r.service?.name||'Servicio',total:0,dentro:0,sobre_limite:0,sobre_7:0,sin_configurar:0,months:new Set(),outMonths:new Set(),open:0});const s=svcMap.get(id);s.total++;s[r.metrics.status]++;s.months.add(r.month);if(['sobre_limite','sobre_7'].includes(r.metrics.status))s.outMonths.add(r.month);if(r.projected)s.open++;});
    const services=[...svcMap.values()].sort((a,b)=>(b.sobre_7*10+b.sobre_limite*4+b.total)-(a.sobre_7*10+a.sobre_limite*4+a.total));
    E.consumptionStudioBudgetServiceBody.innerHTML=services.map((s)=>{const bad=s.sobre_limite+s.sobre_7,rate=s.total?bad/s.total*100:0,signal=s.sobre_7>0?(s.outMonths.size>=2?'Crítico recurrente':'Crítico puntual'):(s.sobre_limite>0?(s.outMonths.size>=2?'Revisar recurrencia':'Exceso puntual'):'Normal');const cls=s.sobre_7>0?'danger':s.sobre_limite>0?'warning':'success';return`<tr><td><strong>${eh(s.name)}</strong>${s.open?`<small class="d-block text-secondary">${s.open} abiertos/proyectados</small>`:''}</td><td>${s.total}</td><td>${s.dentro}</td><td>${s.sobre_limite}</td><td>${s.sobre_7}</td><td><span class="consumption-budget-signal is-${cls}">${eh(signal)}</span>${bad?`<small class="d-block text-secondary mt-1">${formatPercent(rate)} fuera del límite</small>`:''}</td></tr>`;}).join('')||'<tr><td colspan="6" class="text-center text-secondary py-4">Sin pedidos para el período y filtros seleccionados.</td></tr>';
    const detail=rows.filter((r)=>filter==='all'||r.metrics.status===filter).sort((a,b)=>new Date(b.order.created_at)-new Date(a.order.created_at));E.consumptionStudioBudgetOrderCount.textContent=String(detail.length);E.consumptionStudioBudgetOrderBody.innerHTML=detail.map((r)=>`<tr><td><strong>${eh(r.order.order_code||'Pedido')}</strong>${r.projected?'<small class="d-block text-primary">Proyectado</small>':''}</td><td>${eh(r.service?.name||'Servicio')}</td><td>${eh(new Intl.DateTimeFormat('es-AR').format(new Date(r.order.created_at)))}</td><td>${eh(STATUS_LABELS[r.order.status]||r.order.status)}</td><td><strong>${eh(formatCurrency(r.metrics.totalAmount))}</strong></td><td>${r.metrics.limitAmount>0?`${eh(formatCurrency(r.metrics.limitAmount))}<small class="d-block text-secondary">${eh(formatPercent(r.metrics.limitPercent))}</small>`:'—'}</td><td>${r.metrics.sevenAmount>0?eh(formatCurrency(r.metrics.sevenAmount)):'—'}</td><td>${r.metrics.billing>0?eh(formatPercent(r.metrics.totalAmount/r.metrics.billing*100)):'—'}</td><td>${consumptionStudioBudgetBadge(r.metrics.status)}</td></tr>`).join('')||'<tr><td colspan="9" class="text-center text-secondary py-4">Sin pedidos para este filtro.</td></tr>';
    if(!window.Chart||!E.consumptionStudioBudgetChart)return;if(S.consumptionStudioCharts.budget){try{S.consumptionStudioCharts.budget.destroy();}catch{}S.consumptionStudioCharts.budget=null;}
    const months=consumptionStudioMonthKeys(),monthly=new Map(months.map((m)=>[m,{dentro:0,sobre_limite:0,sobre_7:0,sin_configurar:0}]));rows.forEach((r)=>{const b=monthly.get(r.month);if(b)b[r.metrics.status]=(b[r.metrics.status]||0)+1;});
    S.consumptionStudioCharts.budget=new Chart(E.consumptionStudioBudgetChart,{type:'bar',data:{labels:months.map(shortMonthLabel),datasets:[{label:'Dentro del límite',data:months.map((m)=>monthly.get(m).dentro),backgroundColor:'rgba(25,135,84,.72)'},{label:'Sobre límite operativo',data:months.map((m)=>monthly.get(m).sobre_limite),backgroundColor:'rgba(255,193,7,.78)'},{label:'Sobre 7%',data:months.map((m)=>monthly.get(m).sobre_7),backgroundColor:'rgba(220,53,69,.78)'},{label:'Sin configurar',data:months.map((m)=>monthly.get(m).sin_configurar),backgroundColor:'rgba(108,117,125,.55)'}]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom',labels:{boxWidth:10,usePointStyle:true}}},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,ticks:{precision:0},title:{display:true,text:'Cantidad de pedidos'}}}}});
  }

  function consumptionStudioMetricConfig() {
    const metric=E.consumptionStudioMetric?.value||'amount';
    if(metric==='quantity')return{key:'quantity',label:'Cantidad',format:(v,unit='')=>`${formatQty(v)}${unit?` ${unit}`:''}`,axis:'Cantidad'};
    if(metric==='price')return{key:'price',label:'Precio efectivo',format:(v)=>formatCurrency(v),axis:'Precio efectivo'};
    if(metric==='orders')return{key:'orders',label:'Pedidos',format:(v)=>formatQty(v),axis:'Pedidos'};
    return{key:'amount',label:'Gasto',format:(v)=>formatCurrency(v),axis:'Gasto'};
  }

  function buildConsumptionStudioSeries() {
    const metric=consumptionStudioMetricConfig(),serviceId=E.consumptionStudioService?.value||'',materialKey=E.consumptionStudioMaterial?.value||'',classification=E.consumptionStudioClassification?.value||'all',seriesMode=E.consumptionStudioTopN?.value||'10';
    if(seriesMode==='custom')initializeConsumptionStudioCustomSelection(false);
    const breakdown=consumptionStudioResolvedBreakdown(metric.key,serviceId,materialKey),months=consumptionStudioMonthKeys(),rows=consumptionStudioFilteredRows();
    const availableMaterials=consumptionStudioAvailableMaterials(),customAllMaterials=seriesMode!=='custom'||S.consumptionStudioCustomMaterials.size===availableMaterials.length,customAllServices=seriesMode!=='custom'||S.consumptionStudioCustomServices.size===(S.services||[]).length;
    const map=new Map();
    const ensure=(key,label,meta={})=>{if(!map.has(key))map.set(key,{key,label,meta,months:new Map(months.map((m)=>[m,{amount:0,quantity:0,orders:0}]))});return map.get(key);};
    if(breakdown==='service'&&(!materialKey)&&classification==='all'&&['amount','orders'].includes(metric.key)&&S.consumptionStudioServiceRows.length&&customAllMaterials){
      (S.consumptionStudioServiceRows||[]).filter((r)=>(!serviceId||r.service_id===serviceId)&&(seriesMode!=='custom'||S.consumptionStudioCustomServices.has(r.service_id))).forEach((r)=>{const month=String(r.consumption_month||'').slice(0,7);if(!months.includes(month))return;const s=ensure(`service:${r.service_id}`,r.service_name||'Servicio',{type:'service',serviceId:r.service_id});const b=s.months.get(month);b.amount+=number(r.amount);if(r.orders!=null)b.orders+=number(r.orders);});
    } else if(breakdown==='total'&&!materialKey&&classification==='all'&&['amount','orders'].includes(metric.key)&&S.consumptionStudioServiceRows.length&&customAllMaterials&&(serviceId||(seriesMode==='custom'&&!customAllServices))){
      (S.consumptionStudioServiceRows||[]).filter((r)=>(!serviceId||r.service_id===serviceId)&&(seriesMode!=='custom'||S.consumptionStudioCustomServices.has(r.service_id))).forEach((r)=>{const month=String(r.consumption_month||'').slice(0,7);if(!months.includes(month))return;const s=ensure('total','Total consolidado',{type:'total'});const b=s.months.get(month);b.amount+=number(r.amount);if(r.orders!=null)b.orders+=number(r.orders);});
    } else if(breakdown==='total'&&!materialKey&&classification==='all'&&['amount','orders'].includes(metric.key)&&S.consumptionStudioTotalRows.length&&customAllMaterials&&customAllServices&&!serviceId){
      (S.consumptionStudioTotalRows||[]).forEach((r)=>{const month=String(r.consumption_month||'').slice(0,7);if(!months.includes(month))return;const s=ensure('total','Total consolidado',{type:'total'});const b=s.months.get(month);b.amount+=number(r.amount);b.orders+=number(r.orders);});
    } else {
      rows.forEach((r)=>{const month=String(r.consumption_month||'').slice(0,7);if(!months.includes(month))return;let key,label,meta;
        if(breakdown==='service'){key=`service:${r.service_id}`;label=r.service_name||'Servicio';meta={type:'service',serviceId:r.service_id};}
        else if(breakdown==='total'){key='total';label=materialKey?(r.item_name||'Insumo'):'Total consolidado';meta={type:'total',materialKey:materialKey||''};}
        else {const mk=consumptionMaterialIdentity(r);key=`product:${mk}`;label=r.item_name||'Insumo';meta={type:'product',materialKey:mk,unit:r.unit||'unidad',materialId:r.material_id||null};}
        const s=ensure(key,label,meta),b=s.months.get(month);b.amount+=number(r.amount);b.quantity+=number(r.quantity);b.orders+=number(r.orders);
      });
    }
    // Si la proyección está activa, conserva también series que todavía no tienen consumo entregado
    // pero sí aparecen en pedidos abiertos. Sus valores confirmados quedan en cero y la línea punteada
    // permite ver el escenario proyectado sin convertirlo en consumo real.
    if(consumptionStudioProjectionEnabled()){
      consumptionStudioProjectionRows().forEach((r)=>{let key,label,meta;if(breakdown==='service'){key=`service:${r.service_id}`;label=r.service_name||'Servicio';meta={type:'service',serviceId:r.service_id};}else if(breakdown==='total'){key='total';label=materialKey?(r.item_name||'Insumo'):'Total consolidado';meta={type:'total',materialKey:materialKey||''};}else{const mk=consumptionMaterialIdentity(r);key=`product:${mk}`;label=r.item_name||'Insumo';meta={type:'product',materialKey:mk,unit:r.unit||'unidad',materialId:r.material_id||null};}ensure(key,label,meta);});
    }
    const series=[...map.values()].map((s)=>{const values=months.map((m)=>{const b=s.months.get(m)||{amount:0,quantity:0,orders:0};return metric.key==='price'?(b.quantity>0?b.amount/b.quantity:0):number(b[metric.key]);});const total=metric.key==='price'?(()=>{const buckets=[...s.months.values()],q=buckets.reduce((a,b)=>a+b.quantity,0),a=buckets.reduce((x,b)=>x+b.amount,0);return q>0?a/q:0;})():values.reduce((a,b)=>a+b,0);const active=values.filter((v)=>v>0).length,current=values.at(-1)||0,previous=values.at(-2)||0,variation=previous>0?(current-previous)/previous*100:(current>0?100:null),average=months.length?values.reduce((a,b)=>a+b,0)/months.length:0,max=Math.max(0,...values),peakIndex=values.indexOf(max);return{...s,values,total,active,current,previous,variation,average,max,peakMonth:peakIndex>=0?months[peakIndex]:''};});
    series.sort((a,b)=>b.total-a.total||String(a.label).localeCompare(String(b.label),'es'));
    let visibleSeries;
    if(seriesMode==='all'||seriesMode==='custom')visibleSeries=series;
    else if(seriesMode==='none')visibleSeries=[];
    else visibleSeries=series.slice(0,Math.max(1,number(seriesMode)||10));
    return{metric,breakdown,months,series:visibleSeries,allSeries:series,rows,seriesMode};
  }

  function consumptionStudioColor(index,alpha=1) {
    const palette=[[13,110,253],[111,66,193],[32,201,151],[253,126,20],[214,51,132],[13,202,240],[108,117,125],[25,135,84],[220,53,69],[102,16,242],[255,193,7],[20,94,150],[164,90,50],[70,130,180],[128,0,128]];const c=palette[index%palette.length];return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }

  function consumptionStudioFormatValue(value,metric,unit='') {
    if(metric.key==='quantity')return `${formatQty(value)}${unit?` ${unit}`:''}`;
    if(metric.key==='amount'||metric.key==='price')return formatCurrency(value);
    return formatQty(value);
  }

  function renderConsumptionAnalyticsStudio() {
    if(!E.consumptionAnalyticsStudioSection||S.consumptionStudioLoading)return;
    updateConsumptionStudioPeriodControls();
    if(!S.consumptionStudioLoadedKey){E.consumptionStudioContent?.classList.add('d-none');return;}
    const data=buildConsumptionStudioSeries(),{metric,breakdown,months,series}=data,scale=E.consumptionStudioScale?.value||'absolute';
    E.consumptionStudioContent.classList.remove('d-none');
    renderConsumptionStudioProjectionSummary(data);
    renderConsumptionStudioBudgetControl();
    const range=consumptionStudioDateRange();const serviceText=E.consumptionStudioService?.selectedOptions?.[0]?.textContent||'Todos los servicios',materialText=E.consumptionStudioMaterial?.selectedOptions?.[0]?.textContent||'Todos los insumos',classText=E.consumptionStudioClassification?.selectedOptions?.[0]?.textContent||'Todos',seriesMode=E.consumptionStudioTopN?.value||'10',seriesText=E.consumptionStudioTopN?.selectedOptions?.[0]?.textContent||'Series';
    const selectionChips=[range.label,serviceText,materialText,classText,metric.label,breakdown==='service'?'Por servicio':breakdown==='product'?'Por insumo':'Total',seriesText].map((x)=>`<span>${eh(x)}</span>`).join('');
    const customChip=seriesMode==='custom'?`<span class="is-custom"><i class="bi bi-check2-square"></i>${S.consumptionStudioCustomServices.size} servicios · ${S.consumptionStudioCustomMaterials.size} insumos</span><button type="button" class="btn btn-sm btn-outline-primary consumption-studio-edit-selection" data-studio-open-picker><i class="bi bi-sliders me-1"></i>Editar selección</button>`:'';
    E.consumptionStudioSelections.innerHTML=selectionChips+customChip;
    if((metric.key==='quantity'||metric.key==='price')&&!E.consumptionStudioMaterial.value){E.consumptionStudioNotice.innerHTML='<strong>Lectura correcta:</strong> las cantidades y precios de productos diferentes no se consolidan entre sí. El tablero los compara como series independientes. Seleccioná un insumo concreto para obtener totales y contrastarlo entre servicios.';E.consumptionStudioNotice.classList.remove('d-none');}
    else if(!S.consumptionStudioServiceRows.length&&S.consumptionStudioRows.length){E.consumptionStudioNotice.innerHTML='<strong>Compatibilidad parcial:</strong> gasto, cantidad y precio funcionan. Para contar pedidos sin duplicarlos por producto, ejecutá la versión actualizada de <code>consumos-supabase.sql</code>.';E.consumptionStudioNotice.classList.remove('d-none');}
    else E.consumptionStudioNotice.classList.add('d-none');
    if(!series.length){['trend','ranking'].forEach((key)=>{try{S.consumptionStudioCharts[key]?.destroy();}catch{}S.consumptionStudioCharts[key]=null;});const hidden=seriesMode==='none',customEmpty=seriesMode==='custom'&&(!S.consumptionStudioCustomServices.size||!S.consumptionStudioCustomMaterials.size);E.consumptionStudioInsights.innerHTML=hidden?'<div class="consumption-empty compact"><strong>Todas las series están ocultas.</strong><br>Elegí Top 5/10/15, Todos o Selección personalizada para volver a visualizarlas.</div>':customEmpty?'<div class="consumption-empty compact"><strong>La selección personalizada está vacía.</strong><br>Elegí al menos un servicio y un insumo para construir la comparación.</div>':'<div class="consumption-empty compact"><strong>No hay series para mostrar.</strong><br>Probá otro período o combinación de filtros.</div>';E.consumptionStudioSummaryBody.innerHTML=`<tr><td colspan="7" class="text-center text-secondary py-4">${hidden?'Series ocultas':customEmpty?'Selección vacía':'Sin datos'}.</td></tr>`;E.consumptionStudioMatrixHead.innerHTML='';E.consumptionStudioMatrixBody.innerHTML='';['consumptionStudioKpiTotal','consumptionStudioKpiAverage','consumptionStudioKpiCurrent','consumptionStudioKpiVariation','consumptionStudioKpiPeak'].forEach((id)=>{if(E[id])E[id].textContent='—';});E.consumptionStudioSeriesBadge.textContent='0 series';return;}
    const metricSeries=data.allSeries||series,materialKey=E.consumptionStudioMaterial?.value||'';
    const aggregate=months.map((_,i)=>metricSeries.reduce((sum,s)=>sum+s.values[i],0));
    let total=aggregate.reduce((a,b)=>a+b,0),avg=months.length?total/months.length:0,current=aggregate.at(-1)||0,prev=aggregate.at(-2)||0,variation=prev>0?(current-prev)/prev*100:(current>0?100:null),peak=Math.max(0,...aggregate),peakIndex=aggregate.indexOf(peak),aggregateAllowed=true;
    if((metric.key==='quantity'||metric.key==='price')&&!materialKey){aggregateAllowed=false;}
    if(metric.key==='price'&&materialKey){const filtered=consumptionStudioFilteredRows(),amount=filtered.reduce((a,r)=>a+number(r.amount),0),qty=filtered.reduce((a,r)=>a+number(r.quantity),0);total=qty>0?amount/qty:0;const monthly=months.map((m)=>{const rr=filtered.filter((r)=>String(r.consumption_month||'').slice(0,7)===m),a=rr.reduce((x,r)=>x+number(r.amount),0),q=rr.reduce((x,r)=>x+number(r.quantity),0);return q>0?a/q:0;});avg=monthly.filter((v)=>v>0).length?monthly.filter((v)=>v>0).reduce((a,b)=>a+b,0)/monthly.filter((v)=>v>0).length:0;current=monthly.at(-1)||0;prev=monthly.at(-2)||0;variation=prev>0?(current-prev)/prev*100:(current>0?100:null);peak=Math.max(0,...monthly);peakIndex=monthly.indexOf(peak);}
    E.consumptionStudioKpiTotalLabel.textContent=metric.key==='price'?'Precio efectivo medio':'Total período';E.consumptionStudioKpiTotal.textContent=aggregateAllowed?consumptionStudioFormatValue(total,metric):'Por insumo';E.consumptionStudioKpiAverage.textContent=aggregateAllowed?consumptionStudioFormatValue(avg,metric):'—';E.consumptionStudioKpiCurrent.textContent=aggregateAllowed?consumptionStudioFormatValue(current,metric):'—';E.consumptionStudioKpiCurrentFoot.textContent=aggregateAllowed&&months.length?monthLabel(months.at(-1)):'No se mezclan unidades distintas';E.consumptionStudioKpiVariation.innerHTML=aggregateAllowed?consumptionVariationBadge(variation):'<span class="text-secondary">—</span>';E.consumptionStudioKpiPeak.textContent=aggregateAllowed?consumptionStudioFormatValue(peak,metric):'—';E.consumptionStudioKpiPeakFoot.textContent=aggregateAllowed&&peakIndex>=0?monthLabel(months[peakIndex]):'Compará las series';E.consumptionStudioKpiTotalFoot.textContent=`${series.length} de ${metricSeries.length} ${metricSeries.length===1?'serie':'series'} visibles`;E.consumptionStudioSeriesBadge.textContent=`${series.length} ${series.length===1?'serie':'series'}`;
    E.consumptionStudioTrendTitle.textContent=`${metric.label} · ${breakdown==='service'?'por servicio':breakdown==='product'?'por insumo':'total'}`;
    renderConsumptionStudioCharts(data,scale);
    renderConsumptionStudioInsights(data);
    renderConsumptionStudioSummary(data);
    renderConsumptionStudioMatrix(data);
    renderStudioMonthlyInspector();
    renderStudioRadar();
  }

  function destroyConsumptionStudioCharts() {
    Object.keys(S.consumptionStudioCharts||{}).forEach((key)=>{try{S.consumptionStudioCharts[key]?.destroy();}catch{}S.consumptionStudioCharts[key]=null;});
  }

  function renderConsumptionStudioCharts(data,scale) {
    if(!window.Chart){E.consumptionStudioNotice.textContent='No se pudo cargar el motor de gráficos Chart.js. Revisá la conexión.';E.consumptionStudioNotice.classList.remove('d-none');return;}
    const {metric,months,series,breakdown}=data;const budgetChart=S.consumptionStudioCharts.budget;['trend','ranking'].forEach((key)=>{try{S.consumptionStudioCharts[key]?.destroy();}catch{}S.consumptionStudioCharts[key]=null;});S.consumptionStudioCharts.budget=budgetChart||null;
    const labels=months.map(shortMonthLabel),projectionOn=consumptionStudioProjectionEnabled(),projection=projectionOn?buildConsumptionStudioProjectionSeries(data):null;
    // Zoom temporal no modifica los cálculos: únicamente recorta los puntos visibles.
    const zoomChoice=E.studioZoomMonths?.value||'6',zoomSize=zoomChoice==='all'?months.length:Math.min(months.length,Math.max(1,number(zoomChoice))),maxOffset=Math.max(0,months.length-zoomSize);
    S.studioZoomOffset=Math.min(maxOffset,Math.max(0,S.studioZoomOffset||0));
    const zoomStart=Math.max(0,months.length-zoomSize-S.studioZoomOffset),zoomEnd=zoomStart+zoomSize;
    E.studioZoomBack.disabled=zoomStart===0;E.studioZoomForward.disabled=zoomEnd>=months.length;

    const datasets=[];
    series.forEach((s,i)=>{
      const firstPositive=s.values.find((v)=>v>0)||0;const actualValues=scale==='index'&&firstPositive>0?s.values.map((v)=>v>0?v/firstPositive*100:0):s.values;
      datasets.push({label:s.label,data:actualValues,rawValues:s.values,unit:s.meta.unit||'',borderColor:consumptionStudioColor(i,1),backgroundColor:consumptionStudioColor(i,.13),pointBackgroundColor:consumptionStudioColor(i,1),pointRadius:3,pointHoverRadius:5,borderWidth:2,tension:.25,spanGaps:true,fill:false,projection:false});
      if(projectionOn){const p=projection.byKey.get(s.key);if(p){const combined=months.map((m,idx)=>{const pb=p.months.get(m),actualBucket=s.months.get(m)||{amount:0,quantity:0,orders:0};if(metric.key==='price'){const aq=number(actualBucket.quantity),aa=number(actualBucket.amount),pq=number(pb?.quantity),pa=number(pb?.amount);return aq+pq>0?(aa+pa)/(aq+pq):0;}if(metric.key==='orders')return number(s.values[idx])+(pb?.orderIds?.size||0);return number(s.values[idx])+number(pb?.[metric.key]);});const first=combined.find((v)=>v>0)||0;const chartValues=scale==='index'&&first>0?combined.map((v)=>v>0?v/first*100:0):combined;datasets.push({label:`${s.label} · con proyección`,data:chartValues,rawValues:combined,unit:s.meta.unit||'',borderColor:consumptionStudioColor(i,.82),backgroundColor:'transparent',pointRadius:2,pointHoverRadius:4,borderWidth:2,borderDash:[7,5],tension:.25,spanGaps:true,fill:false,projection:true});}}
    });
    const visibleLabels=labels.slice(zoomStart,zoomEnd);
    const visibleDatasets=datasets.map((dataset)=>({...dataset,data:dataset.data.slice(zoomStart,zoomEnd),rawValues:dataset.rawValues.slice(zoomStart,zoomEnd),serviceId:series.find((item)=>dataset.label===item.label||dataset.label===`${item.label} · con proyección`)?.meta?.serviceId||''}));
    S.consumptionStudioCharts.trend=new Chart(E.consumptionStudioTrendChart,{type:'line',data:{labels:visibleLabels,datasets:visibleDatasets},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'nearest',intersect:false},plugins:{legend:{display:series.length<=10,position:'bottom',labels:{boxWidth:10,usePointStyle:true,padding:14}},tooltip:{callbacks:{label:(ctx)=>{const ds=ctx.dataset,raw=ds.rawValues?.[ctx.dataIndex]??ctx.raw;const real=consumptionStudioFormatValue(raw,metric,ds.unit);const prefix=ds.projection?'Confirmado + pedidos abiertos':'Confirmado';return scale==='index'?`${prefix} · ${ds.label}: ${real} · índice ${number(ctx.raw).toLocaleString('es-AR',{maximumFractionDigits:1})}`:`${prefix} · ${ds.label}: ${real}`;}}}},onClick:(_,elements)=>{if(!elements.length)return;const point=elements[0],dataset=visibleDatasets[point.datasetIndex],month=months[zoomStart+point.index];if(dataset?.serviceId)E.studioInspectorService.value=dataset.serviceId;if(month)E.studioInspectorMonthB.value=month;renderStudioMonthlyInspector();E.studioMonthlyInspector?.scrollIntoView({behavior:'smooth',block:'start'});},scales:{x:{grid:{display:false}},y:{beginAtZero:true,title:{display:true,text:scale==='index'?'Índice base 100':metric.axis},ticks:{callback:(v)=>scale==='index'?v:(metric.key==='amount'||metric.key==='price'?compactCurrency(v):formatQty(v))}}}}});
    const ranked=series.slice().sort((a,b)=>b.total-a.total),actualValues=ranked.map((s)=>s.total),rankDatasets=[{label:'Confirmado',data:actualValues,backgroundColor:ranked.map((_,i)=>consumptionStudioColor(i,.62)),borderColor:ranked.map((_,i)=>consumptionStudioColor(i,1)),borderWidth:1}];
    if(projectionOn){rankDatasets.push({label:'Confirmado + proyección',data:ranked.map((s)=>{const p=projection.byKey.get(s.key);if(!p)return s.total;if(metric.key==='price'){let a=0,q=0;months.forEach((m)=>{const ab=s.months.get(m)||{},pb=p.months.get(m)||{};a+=number(ab.amount)+number(pb.amount);q+=number(ab.quantity)+number(pb.quantity);});return q>0?a/q:0;}if(metric.key==='orders')return s.total+[...p.months.values()].reduce((sum,b)=>sum+(b.orderIds?.size||0),0);return s.total+[...p.months.values()].reduce((sum,b)=>sum+number(b[metric.key]),0);}),backgroundColor:ranked.map((_,i)=>consumptionStudioColor(i,.18)),borderColor:ranked.map((_,i)=>consumptionStudioColor(i,.9)),borderWidth:2,borderDash:[5,4]});}
    S.consumptionStudioCharts.ranking=new Chart(E.consumptionStudioRankingChart,{type:'bar',data:{labels:ranked.map((s)=>s.label),datasets:rankDatasets},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:projectionOn,position:'bottom'},tooltip:{callbacks:{label:(ctx)=>`${ctx.dataset.label}: ${consumptionStudioFormatValue(ctx.raw,metric,ranked[ctx.dataIndex]?.meta.unit||'')}`}}},scales:{x:{beginAtZero:true,ticks:{callback:(v)=>metric.key==='amount'||metric.key==='price'?compactCurrency(v):formatQty(v)}},y:{grid:{display:false}}},onClick:(_,elements)=>{if(!elements.length)return;const target=ranked[elements[0].index];if(breakdown==='service'&&target.meta.serviceId){E.consumptionStudioService.value=target.meta.serviceId;renderConsumptionAnalyticsStudio();}else if(breakdown==='product'&&target.meta.materialKey){E.consumptionStudioMaterial.value=target.meta.materialKey;renderConsumptionAnalyticsStudio();}}}});
  }

  // Una sola fuente de datos para el radar visual y sus dos exportaciones.
  // Consumo confirmado: fecha contable en consumption_month. Abiertos: creación del pedido.
  function studioRadarReportData() {
    const months=consumptionStudioMonthKeys(),monthBefore=months.at(-2),monthNow=months.at(-1);
    if(!monthBefore||!monthNow)return null;
    const scenario=E.studioRadarScenario?.value||'total';
    const map=new Map();
    const ensure=(id,name)=>{const key=String(id||'sin-servicio');if(!map.has(key))map.set(key,{id:key,name:name||'Servicio sin identificar',before:0,now:0,open:0,openCount:0});return map.get(key);};
    const source=(S.consumptionStudioServiceRows||[]).length?S.consumptionStudioServiceRows:(S.consumptionStudioRows||[]);
    source.forEach(r=>{const m=String(r.consumption_month||'').slice(0,7);if(m!==monthBefore&&m!==monthNow)return;ensure(r.service_id,r.service_name)[m===monthBefore?'before':'now']+=number(r.amount);});
    (S.orders||[]).forEach(o=>{if(!['pendiente','preparacion','enviado'].includes(o.status)||String(o.created_at||'').slice(0,7)!==monthNow)return;const sv=serviceById(o.service_id);const row=ensure(o.service_id,sv?.name);row.open+=number(o.total_amount);row.openCount+=1;});
    const EPS=.005;
    const rows=[...map.values()].map(r=>{const current=scenario==='confirmed'?r.now:scenario==='open'?r.open:r.now+r.open;const diff=current-r.before;const direction=diff>EPS?'up':diff< -EPS?'down':'same';const pct=r.before>EPS?diff/r.before:current>EPS?null:0;return {...r,current,diff,direction,pct};}).sort((a,b)=>b.diff-a.diff||a.name.localeCompare(b.name,'es'));
    const increased=rows.filter(r=>r.direction==='up'),decreased=rows.filter(r=>r.direction==='down'),unchanged=rows.filter(r=>r.direction==='same');
    const changed=increased.length+decreased.length;
    const totalBefore=rows.reduce((acc,r)=>acc+r.before,0),totalCurrent=rows.reduce((acc,r)=>acc+r.current,0);
    return {rows,increased,decreased,unchanged,changed,monthBefore,monthNow,scenario,totalBefore,totalCurrent,totalDelta:totalCurrent-totalBefore,upPct:changed?100*increased.length/changed:0,downPct:changed?100*decreased.length/changed:0};
  }

  function studioRadarScenarioLabel(scenario) {
    return scenario==='confirmed'?'Último mes confirmado':scenario==='open'?'Pedidos abiertos del último mes':'Último mes confirmado + pedidos abiertos';
  }

  function studioRadarPercentLabel(row) {
    if(row.pct===null)return row.direction==='up'?'Nuevo / sin base':'Sin base';
    return formatSignedPercent(row.pct*100);
  }

  function renderStudioRadar() {
    if(!E.studioRadarRows||!S.consumptionStudioLoadedKey)return;
    const data=studioRadarReportData();
    if(!data){E.studioRadarRows.innerHTML='<tr><td colspan="7">Se necesitan al menos dos meses.</td></tr>';return;}
    const {rows,increased,decreased,unchanged,changed,upPct,downPct,scenario}=data;
    const kpis=document.getElementById('studioRadarKpis');
    if(kpis) kpis.innerHTML=`<div class="studio-radar-kpi is-up"><small>Aumentaron</small><strong>${increased.length}</strong><span>${formatPercent(upPct)} de los que cambiaron</span></div><div class="studio-radar-kpi is-down"><small>Disminuyeron</small><strong>${decreased.length}</strong><span>${formatPercent(downPct)} de los que cambiaron</span></div><div class="studio-radar-kpi"><small>Sin variación</small><strong>${unchanged.length}</strong><span>Fuera del denominador</span></div><div class="studio-radar-kpi"><small>Con cambios</small><strong>${changed}</strong><span>Sobre ${rows.length} servicios listados</span></div>`;
    const bar=document.getElementById('studioRadarDistributionBar');if(bar){bar.innerHTML=changed?`<span style="width:${upPct}%" class="radar-bar-up"></span><span style="width:${downPct}%" class="radar-bar-down"></span>`:'<span class="radar-bar-none" style="width:100%"></span>';bar.setAttribute('aria-label',`${formatPercent(upPct)} aumentaron y ${formatPercent(downPct)} disminuyeron, sobre ${changed} servicios con variación`);}
    const caption=document.getElementById('studioRadarDistributionCaption');if(caption)caption.textContent=`${increased.length} aumentaron (${formatPercent(upPct)}) · ${decreased.length} disminuyeron (${formatPercent(downPct)}) · ${unchanged.length} sin cambios. Base: ${changed} servicios con variaciones; ${studioRadarScenarioLabel(scenario).toLowerCase()}.`;
    const deltaLabel=document.getElementById('studioRadarDeltaLabel');if(deltaLabel)deltaLabel.textContent=scenario==='confirmed'?'Δ confirmado':scenario==='open'?'Δ abiertos':'Δ escenario';
    const search=normalize(E.studioRadarSearch?.value||'');const visible=rows.filter(r=>!search||normalize(r.name).includes(search));
    E.studioRadarRows.innerHTML=visible.map(r=>`<tr><td><strong>${eh(r.name)}</strong></td><td>${eh(formatCurrency(r.before))}</td><td>${eh(formatCurrency(r.now))}</td><td>${eh(formatCurrency(r.open))}</td><td><strong>${eh(formatCurrency(r.now+r.open))}</strong></td><td class="${r.direction==='up'?'studio-inspector-up':r.direction==='down'?'studio-inspector-down':''}">${eh(formatCurrency(r.diff))}<small class="d-block">${eh(studioRadarPercentLabel(r))}</small></td><td><button type="button" class="btn btn-sm btn-outline-primary" data-studio-audit="${ea(r.id)}">Auditar</button></td></tr>`).join('')||'<tr><td colspan="7" class="text-center text-secondary py-4">Sin servicios para este filtro.</td></tr>';
  }

  function exportStudioRadarXlsx() {
    if(!window.XLSX)return toast('No se pudo cargar el generador de Excel.','error');
    const d=studioRadarReportData();if(!d)return toast('Seleccioná al menos dos meses.','error');
    try{
      const wb=XLSX.utils.book_new(),records=[['Servicio',`Mes anterior ${d.monthBefore}`,`${studioRadarScenarioLabel(d.scenario)} ${d.monthNow}`,'Variación porcentual']];
      d.rows.forEach(r=>records.push([r.name,r.before,r.current,r.pct]));
      const ws=XLSX.utils.aoa_to_sheet(records);ws['!cols']=[{wch:52},{wch:25},{wch:38},{wch:24}];ws['!autofilter']={ref:ws['!ref']};
      for(let i=2;i<=records.length;i++){
        ['B','C'].forEach(c=>{const cell=ws[`${c}${i}`];if(cell){cell.t='n';cell.z='"$" #,##0.00;[Red]("$" #,##0.00)';}});
        const pct=ws[`D${i}`];if(pct&&typeof pct.v==='number'){pct.t='n';pct.z='+0.0%;-0.0%;0.0%';}
      }
      XLSX.utils.book_append_sheet(wb,ws,'Comparación servicios');
      const summary=XLSX.utils.aoa_to_sheet([['Indicador','Valor'],['Servicios listados',d.rows.length],['Servicios con variación',d.changed],['Aumentaron',d.increased.length],['Disminuyeron',d.decreased.length],['Sin variación',d.unchanged.length],['Porcentaje que aumentaron',d.upPct/100],['Porcentaje que disminuyeron',d.downPct/100],['Total mes anterior',d.totalBefore],['Total escenario seleccionado',d.totalCurrent],['Diferencia monetaria',d.totalDelta]]);
      summary['!cols']=[{wch:38},{wch:24}];['B7','B8'].forEach(k=>summary[k].z='0.00%');['B9','B10','B11'].forEach(k=>summary[k].z='"$" #,##0.00');XLSX.utils.book_append_sheet(wb,summary,'Resumen numérico');
      XLSX.writeFile(wb,`Radar_Servicios_CleanIt_${d.monthBefore}_${d.monthNow}_${d.scenario}.xlsx`);toast('Excel numérico del radar generado.','success');
    }catch(error){console.error(error);toast(error.message||'Error al generar el Excel del radar.','error');}
  }

  function exportStudioRadarPdf() {
    if(!window.jspdf?.jsPDF)return toast('No se pudo cargar el generador de PDF.','error');
    const d=studioRadarReportData();if(!d)return toast('Seleccioná al menos dos meses.','error');
    try{
      const {jsPDF}=window.jspdf,doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});const W=297,H=210,L=12,R=285;let y=14;
      const font=(size=9,bold=false)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);};
      const print=(s,x,yy,align)=>doc.text(pdfSafeText(String(s)),x,yy,align?{align}:undefined);
      const newPage=()=>{doc.addPage();y=14;};const enough=(h)=>{if(y+h>197)newPage();};
      doc.setFillColor(15,49,100);doc.rect(0,0,W,27,'F');doc.setTextColor(255);font(16,true);print('RADAR DE EVOLUCION DE SERVICIOS',L,12);font(9);print(`Clean It  |  ${d.monthBefore} vs ${d.monthNow}  |  ${studioRadarScenarioLabel(d.scenario)}`,L,20);doc.setTextColor(25);y=35;
      font(10,true);print('RESUMEN CUANTITATIVO',L,y);y+=7;
      const cards=[['Aumentaron',d.increased.length,formatPercent(d.upPct)],['Disminuyeron',d.decreased.length,formatPercent(d.downPct)],['Sin variacion',d.unchanged.length,'Excluidos'],['Con cambios',d.changed,`de ${d.rows.length} listados`]];
      cards.forEach((c,i)=>{const x=L+i*70;doc.setFillColor(246,248,252);doc.roundedRect(x,y,65,23,2,2,'F');font(8);print(c[0],x+4,y+6);font(15,true);print(String(c[1]),x+4,y+14);font(8);print(c[2],x+31,y+14);});y+=30;
      doc.setFillColor(230,233,239);doc.roundedRect(L,y,R-L,6,1.5,1.5,'F');if(d.changed){doc.setFillColor(33,150,83);doc.roundedRect(L,y,(R-L)*d.upPct/100,6,1,1,'F');doc.setFillColor(205,69,69);doc.rect(L+(R-L)*d.upPct/100,y,(R-L)*d.downPct/100,6,'F');}y+=12;
      font(8);print(`Base: ${d.changed} servicios con cambios. Los ${d.unchanged.length} sin variacion no integran el denominador.`,L,y);y+=7;
      print(`Gasto mes anterior: ${formatCurrency(d.totalBefore)}    |    Escenario evaluado: ${formatCurrency(d.totalCurrent)}    |    Diferencia: ${formatCurrency(d.totalDelta)}`,L,y);y+=11;
      font(10,true);print('LECTURA CUALITATIVA',L,y);y+=6;
      const topUp=[...d.increased].sort((a,b)=>b.diff-a.diff).slice(0,3);const topDown=[...d.decreased].sort((a,b)=>a.diff-b.diff).slice(0,3);
      const notes=[`En el escenario seleccionado, ${d.increased.length} servicios aumentaron y ${d.decreased.length} disminuyeron. Se registraron ${d.unchanged.length} sin variacion, incluidos los que no tienen actividad en ambos meses.`,topUp.length?`Mayores aumentos absolutos: ${topUp.map(r=>`${r.name} (${formatCurrency(r.diff)})`).join('; ')}.`:'No se registraron aumentos monetarios.',topDown.length?`Mayores disminuciones absolutas: ${topDown.map(r=>`${r.name} (${formatCurrency(r.diff)})`).join('; ')}.`:'No se registraron disminuciones monetarias.',d.scenario!=='confirmed'?'Los pedidos abiertos son compromisos proyectados, no consumos ejecutados. Un aumento no implica necesariamente desperdicio: verificar necesidad, volumen e historico antes de intervenir.':'La comparacion considera solo consumo confirmado; la ausencia de pedidos en el ultimo mes puede explicar bajas que no representan una mejora estructural.'];
      notes.forEach(note=>{const lines=doc.splitTextToSize(pdfSafeText(note),R-L-6);enough(lines.length*4+3);font(8);doc.text(lines,L+2,y);y+=lines.length*4+3;});y+=6;
      enough(17);font(10,true);print('DETALLE COMPLETO POR SERVICIO',L,y);y+=6;
      const widths=[95,40,48,38,40],starts=[L,L+95,L+135,L+183,L+221];
      const head=()=>{doc.setFillColor(235,241,250);doc.rect(L,y,R-L,8,'F');font(7,true);['Servicio','Mes anterior','Escenario actual','Diferencia $','Variacion %'].forEach((s,i)=>print(s,starts[i]+2,y+5));y+=8;};head();
      d.rows.forEach(r=>{const name=doc.splitTextToSize(pdfSafeText(r.name),90).slice(0,2),rh=Math.max(7,name.length*3.3+2);if(y+rh>197){newPage();head();}font(7);doc.text(name,starts[0]+2,y+4);print(formatCurrency(r.before),starts[1]+2,y+4);print(formatCurrency(r.current),starts[2]+2,y+4);print(formatCurrency(r.diff),starts[3]+2,y+4);print(studioRadarPercentLabel(r),starts[4]+2,y+4);doc.setDrawColor(232);doc.line(L,y+rh,R,y+rh);y+=rh;});
      const totalPages=doc.internal.getNumberOfPages();for(let pg=1;pg<=totalPages;pg++){doc.setPage(pg);font(7);doc.setTextColor(115);print(`Clean It · Radar de servicios · ${d.monthBefore} / ${d.monthNow}`,L,204);doc.text(`Pagina ${pg} de ${totalPages}`,R,204,{align:'right'});}
      doc.save(`Radar_Servicios_CleanIt_${d.monthBefore}_${d.monthNow}_${d.scenario}.pdf`);toast('Informe PDF del radar generado.','success');
    }catch(error){console.error(error);toast(error.message||'Error al generar el PDF del radar.','error');}
  }

  // Auditoría de variaciones: consumo confirmado consolidado y pedidos aún abiertos.
  function studioInspectorData() {
    const serviceId=E.studioInspectorService?.value||'',a=E.studioInspectorMonthA?.value||'',b=E.studioInspectorMonthB?.value||'';
    const map=new Map();
    const add=(item,month,projected)=>{
      if(![a,b].includes(month))return;
      const key=consumptionMaterialIdentity(item),label=item.item_name||'Insumo',unit=item.unit||'unidad';
      const id=`${key}|${unit}`;
      if(!map.has(id))map.set(id,{id,label,unit,sku:item.item_sku||'',aQty:0,bQty:0,aAmount:0,bAmount:0,openQty:0,openAmount:0});
      const r=map.get(id);if(projected){if(month===b){r.openQty+=number(item.quantity);r.openAmount+=number(item.amount);}}else if(month===a){r.aQty+=number(item.quantity);r.aAmount+=number(item.amount);}else{r.bQty+=number(item.quantity);r.bAmount+=number(item.amount);}
    };
    (S.consumptionStudioRows||[]).filter((r)=>r.service_id===serviceId).forEach((r)=>add(r,String(r.consumption_month||'').slice(0,7),false));
    const openOrders=(S.orders||[]).filter((o)=>o.service_id===serviceId&&['pendiente','preparacion','enviado'].includes(o.status)&&String(o.created_at||'').slice(0,7)===b);
    const byOrder=new Map(openOrders.map((o)=>[o.id,o]));
    const detail=[];
    // Usar el mismo criterio monetario que el gráfico, incluyendo descuento Naón.
    const itemsByOrder=new Map();
    (S.orderItems||[]).forEach((item)=>{if(byOrder.has(item.order_id)){if(!itemsByOrder.has(item.order_id))itemsByOrder.set(item.order_id,[]);itemsByOrder.get(item.order_id).push(item);}});
    openOrders.forEach((order)=>{const items=itemsByOrder.get(order.id)||[];const gross=items.reduce((sum,item)=>sum+Math.max(0,number(item.line_total)||number(item.quantity)*number(item.unit_price)),0);
      (items.length?items:[{item_name:'Sin detalle de insumos',quantity:0,unit:'unidad'}]).forEach((item,index)=>{const raw=Math.max(0,number(item.line_total)||number(item.quantity)*number(item.unit_price));const amount=gross>0?number(order.total_amount)*raw/gross:(index===0?number(order.total_amount):0);const row={...item,item_name:item.item_name||item.custom_name||'Insumo',amount};add(row,b,true);detail.push({...row,order});});
    });
    const rows=[...map.values()].sort((x,y)=>Math.abs(y.bAmount+y.openAmount-y.aAmount)-Math.abs(x.bAmount+x.openAmount-x.aAmount)||x.label.localeCompare(y.label,'es'));
    return{serviceId,a,b,rows,openOrders,detail};
  }

  function renderStudioMonthlyInspector() {
    if(!E.studioInspectorService||!S.consumptionStudioLoadedKey)return;
    const months=consumptionStudioMonthKeys(),services=[...new Map([...(S.services||[]).map((s)=>[s.id,s]),...(S.consumptionStudioRows||[]).map((r)=>[r.service_id,{id:r.service_id,name:r.service_name||'Servicio'}])].filter(([id])=>Boolean(id))).values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'es'));
    const prevService=E.studioInspectorService.value,preferred=prevService||E.consumptionStudioService?.value||'';
    E.studioInspectorService.innerHTML='<option value="">Seleccionar servicio...</option>'+services.map((service)=>`<option value="${ea(service.id)}">${eh(service.name)}</option>`).join('');
    if(services.some((s)=>s.id===preferred))E.studioInspectorService.value=preferred;
    const opts=months.map((m)=>`<option value="${ea(m)}">${eh(monthLabel(m))}</option>`).join('');
    const chosenA=E.studioInspectorMonthA.value,chosenB=E.studioInspectorMonthB.value;
    E.studioInspectorMonthA.innerHTML=opts;E.studioInspectorMonthB.innerHTML=opts;
    E.studioInspectorMonthA.value=months.includes(chosenA)?chosenA:(months.at(-2)||months.at(-1)||'');
    E.studioInspectorMonthB.value=months.includes(chosenB)?chosenB:(months.at(-1)||'');
    if(!E.studioInspectorService.value){E.studioInspectorRows.innerHTML='<tr><td colspan="10" class="studio-inspector-empty">Seleccioná un servicio para examinar su composición mensual.</td></tr>';E.studioInspectorSummary.innerHTML='';E.studioInspectorOpenOrders.innerHTML='';return;}
    const info=studioInspectorData(),sum=(key)=>info.rows.reduce((n,r)=>n+number(r[key]),0),a=sum('aAmount'),b=sum('bAmount'),opened=sum('openAmount'),delta=b-a,percentage=a>0?delta/a*100:null;
    E.studioInspectorSummary.innerHTML=[['Confirmado · referencia',formatCurrency(a)],['Confirmado · evaluado',formatCurrency(b)],['Variación confirmada',`${formatCurrency(delta)}${percentage==null?' (sin base)':` (${formatSignedPercent(percentage)})`}`],['Pendiente de entrega',formatCurrency(opened)],['Escenario total evaluado',formatCurrency(b+opened)]].map(([k,v])=>`<div class="studio-inspector-stat"><small>${eh(k)}</small><strong>${eh(v)}</strong></div>`).join('');
    E.studioInspectorRows.innerHTML=info.rows.map((r)=>{const dq=r.bQty-r.aQty,da=r.bAmount-r.aAmount;return `<tr><td><strong>${eh(r.label)}</strong>${r.sku?`<small class="d-block text-secondary">${eh(r.sku)}</small>`:''}</td><td>${eh(r.unit)}</td><td>${eh(formatQty(r.aQty))}</td><td>${eh(formatQty(r.bQty))}</td><td class="${dq>0?'studio-inspector-up':dq<0?'studio-inspector-down':''}">${eh((dq>0?'+':'')+formatQty(dq))}</td><td>${eh(formatCurrency(r.aAmount))}</td><td>${eh(formatCurrency(r.bAmount))}</td><td class="${da>0?'studio-inspector-up':da<0?'studio-inspector-down':''}">${eh(formatCurrency(da))}</td><td>${eh(formatQty(r.openQty))}</td><td>${eh(formatCurrency(r.openAmount))}</td></tr>`;}).join('')||'<tr><td colspan="10" class="studio-inspector-empty">Sin insumos registrados en estos meses.</td></tr>';
    const projectedHeaderTotal=info.openOrders.reduce((sum,o)=>sum+number(o.total_amount),0);
    const projectedOrderCount=info.openOrders.length;
    E.studioInspectorOpenOrders.innerHTML=`<div class="alert alert-info py-2 mb-2"><strong>Proyección desde pedidos:</strong> ${eh(formatCurrency(projectedHeaderTotal))} · ${projectedOrderCount} pedido(s) abierto(s). El gráfico suma este importe al consumo confirmado del mes.</div>`+info.openOrders.map((o)=>{const items=info.detail.filter((r)=>r.order.id===o.id);return `<div class="studio-order-card"><strong>${eh(o.order_code||String(o.id).slice(0,8))}</strong> · ${eh(STATUS_LABELS[o.status]||o.status)} · ${eh(String(o.created_at||'').slice(0,10))} · ${eh(formatCurrency(o.total_amount))}${items.length?`<ul>${items.map((r)=>`<li>${eh(r.item_name)} — ${eh(formatQty(r.quantity))} ${eh(r.unit||'unidad')} · ${eh(formatCurrency(r.amount))}</li>`).join('')}</ul>`:'<div class="text-secondary">Sin artículos cargados en memoria.</div>'}</div>`;}).join('')||'<p class="text-secondary small">No hay pedidos abiertos para este servicio en el mes evaluado.</p>';
  }

  function exportStudioMonthlyInspectorCsv() {
    const info=studioInspectorData();if(!info.serviceId)return toast('Seleccioná un servicio antes de exportar.','error');
    const name=E.studioInspectorService.selectedOptions[0]?.textContent||'Servicio';
    const data=[['Servicio','Mes referencia','Mes evaluado','Insumo','SKU','Unidad','Cantidad referencia','Cantidad evaluado','Diferencia cantidad','Gasto referencia','Gasto evaluado','Diferencia gasto','Cantidad abierta evaluado','Proyección abierta evaluado'],...info.rows.map((r)=>[name,info.a,info.b,r.label,r.sku,r.unit,r.aQty,r.bQty,r.bQty-r.aQty,r.aAmount,r.bAmount,r.bAmount-r.aAmount,r.openQty,r.openAmount])];
    const csv='\uFEFF'+data.map((row)=>row.map((value)=>`"${String(value??'').replace(/"/g,'""')}"`).join(';')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`auditoria-insumos-${info.a}-vs-${info.b}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function renderConsumptionStudioInsights(data) {
    const {metric,series,months,rows}=data,insights=[];if(consumptionStudioProjectionEnabled()){const open=consumptionStudioOpenOrders(),value=open.reduce((a,o)=>a+number(o.total_amount),0);if(open.length)insights.push({level:'info',icon:'bi-graph-up-arrow',title:'Proyección operativa activa',detail:`${open.length} pedidos abiertos suman ${formatCurrency(value)} y se muestran separados del consumo confirmado. Revisá especialmente durables o saltos de cantidad antes de aprobar/entregar.`});}const sortedUp=series.filter((s)=>s.variation!=null).slice().sort((a,b)=>b.variation-a.variation),sortedDown=sortedUp.slice().sort((a,b)=>a.variation-b.variation);
    if(sortedUp[0]&&sortedUp[0].variation>=20)insights.push({level:sortedUp[0].variation>=50?'warning':'info',icon:'bi-arrow-up-right',title:'Mayor crecimiento mensual',detail:`${sortedUp[0].label}: ${formatSignedPercent(sortedUp[0].variation)} vs. mes anterior.`});
    if(sortedDown[0]&&sortedDown[0].variation<=-20)insights.push({level:'normal',icon:'bi-arrow-down-right',title:'Mayor caída mensual',detail:`${sortedDown[0].label}: ${formatSignedPercent(sortedDown[0].variation)} vs. mes anterior.`});
    const materialKey=E.consumptionStudioMaterial?.value||'',serviceId=E.consumptionStudioService?.value||'';
    if(materialKey){const relevant=rows.filter((r)=>consumptionMaterialIdentity(r)===materialKey);const meta=relevant[0];if(meta){const cls=consumptionItemClassification({materialId:meta.material_id,itemName:meta.item_name});const monthMap=new Map(months.map((m)=>[m,{quantity:0,amount:0,orders:0}]));relevant.forEach((r)=>{const m=String(r.consumption_month).slice(0,7),b=monthMap.get(m);if(b){b.quantity+=number(r.quantity);b.amount+=number(r.amount);b.orders+=number(r.orders);}});const profile=consumptionRecurrenceProfile({serviceId:serviceId||'all',serviceName:serviceId?(S.services.find((s)=>s.id===serviceId)?.name||'Servicio'):'Todos',materialKey,materialId:meta.material_id,itemName:meta.item_name,sku:meta.item_sku,unit:meta.unit||'unidad'},months,(m)=>monthMap.get(m));if(profile&&(profile.durableRepeat||profile.semiDurableRepeat||profile.highVolume)){insights.push({level:profile.durableRepeat?'danger':'warning',icon:'bi-arrow-repeat',title:`${cls.label}: ${profile.pattern}`,detail:`Aparece en ${profile.activeMonths}/${profile.periodMonths} meses recientes · ${formatQty(profile.totalQuantity)} ${profile.unit} en ${formatQty(profile.totalOrders)} pedidos.`});}
        const last=monthMap.get(months.at(-1))||{},prev=monthMap.get(months.at(-2))||{},q1=number(last.quantity),q0=number(prev.quantity),p1=q1>0?number(last.amount)/q1:0,p0=q0>0?number(prev.amount)/q0:0;if(q1>0&&q0>0&&p0>0){const quantityEffect=(q1-q0)*p0,priceEffect=q1*(p1-p0),diff=number(last.amount)-number(prev.amount);insights.push({level:'info',icon:'bi-diagram-3',title:'Qué explica el cambio de gasto',detail:`Δ gasto ${formatCurrency(diff)} · efecto cantidad ${formatCurrency(quantityEffect)} · efecto precio ${formatCurrency(priceEffect)}. Precio efectivo: ${formatCurrency(p0)} → ${formatCurrency(p1)}.`});}}
    }
    const top=series[0];if(top&&series.length>1){const sum=series.reduce((a,s)=>a+s.total,0),share=sum>0?top.total/sum*100:0;if(share>=40)insights.push({level:'info',icon:'bi-pie-chart',title:'Concentración relevante',detail:`${top.label} explica ${formatPercent(share)} del valor visible de la métrica seleccionada.`});}
    if(!insights.length)insights.push({level:'normal',icon:'bi-check-circle',title:'Sin desvíos fuertes en este filtro',detail:'No aparecen cambios mensuales o recurrencias que superen los umbrales de atención del tablero.'});
    E.consumptionStudioInsights.innerHTML=insights.slice(0,6).map((x)=>`<article class="consumption-studio-insight is-${ea(x.level)}"><i class="bi ${ea(x.icon)}"></i><div><strong>${eh(x.title)}</strong><p>${eh(x.detail)}</p></div></article>`).join('');
  }

  function renderConsumptionStudioSummary(data) {
    const {metric,series}=data;E.consumptionStudioSummaryBody.innerHTML=series.map((s)=>`<tr><td><strong>${eh(s.label)}</strong></td><td>${eh(consumptionStudioFormatValue(s.total,metric,s.meta.unit||''))}</td><td>${eh(consumptionStudioFormatValue(s.average,metric,s.meta.unit||''))}</td><td>${eh(consumptionStudioFormatValue(s.current,metric,s.meta.unit||''))}</td><td>${consumptionVariationBadge(s.variation)}</td><td>${s.active}/${data.months.length}</td><td>${eh(consumptionStudioFormatValue(s.max,metric,s.meta.unit||''))}<small class="d-block text-secondary">${s.peakMonth?eh(monthLabel(s.peakMonth)):'—'}</small></td></tr>`).join('')||'<tr><td colspan="7" class="text-center text-secondary py-4">Sin series.</td></tr>';
  }

  function renderConsumptionStudioMatrix(data) {
    const {metric,series,months}=data;E.consumptionStudioMatrixHead.innerHTML=`<tr><th>Serie</th>${months.map((m)=>`<th>${eh(shortMonthLabel(m))}<small class="d-block text-secondary">${eh(m.slice(0,4))}</small></th>`).join('')}</tr>`;
    E.consumptionStudioMatrixBody.innerHTML=series.map((s)=>{const max=Math.max(1,...s.values);return`<tr><td><strong>${eh(s.label)}</strong></td>${s.values.map((v)=>{const intensity=v>0?Math.max(.08,Math.min(.72,v/max*.72)):0;return`<td class="consumption-studio-heat" style="--heat:${intensity.toFixed(2)}" title="${ea(`${s.label} · ${consumptionStudioFormatValue(v,metric,s.meta.unit||'')}`)}">${v>0?eh(consumptionStudioFormatValue(v,metric,s.meta.unit||'')):'—'}</td>`;}).join('')}</tr>`;}).join('');
  }

  function applyConsumptionAnalysisView() {
    const view=E.consumptionAnalysisView?.value||'complete';const show=(id,visible)=>E[id]?.classList.toggle('d-none',!visible);
    show('consumptionManagementAnalysis',['complete','executive'].includes(view));show('consumptionPrioritySection',['complete','executive','services'].includes(view));show('consumptionIntelligenceSection',['complete','executive','recurrence'].includes(view));show('consumptionFullAnalysisSection',['complete','services','products'].includes(view));show('consumptionAnalyticsStudioSection',['complete','visual'].includes(view));show('consumptionServiceSummarySection',['complete','services'].includes(view));show('consumptionProductDetailSection',['complete','products'].includes(view));show('consumptionRecurrenceSection',['complete','executive','recurrence'].includes(view));if(E.consumptionServiceRankingBlock)E.consumptionServiceRankingBlock.classList.toggle('d-none',view==='products');if(E.consumptionProductRankingBlock)E.consumptionProductRankingBlock.classList.toggle('d-none',view==='services');
  }

  function consumptionExportDetailRows() {
    const mode=getConsumptionMode();
    if(mode==='range') return S.consumptionRangeRows.map((r)=>({
      Servicio:r.service_name,Producto:r.item_name,SKU:r.item_sku||'',Unidad:r.unit||'unidad',Cantidad:number(r.range_quantity),Gasto:number(r.range_amount),Pedidos:number(r.range_orders)
    }));
    return S.consumptionRows.map((r)=>({
      Servicio:r.service_name,Producto:r.item_name,SKU:r.item_sku||'',Unidad:r.unit||'unidad',Cantidad:number(r.month_quantity),Gasto:number(r.month_amount),Pedidos:number(r.month_orders),Cantidad_mes_anterior:number(r.previous_month_quantity),Promedio_3_meses:number(r.avg_previous_3_quantity),Cantidad_historica:number(r.historical_quantity),Gasto_historico:number(r.historical_amount)
    }));
  }

  function consumptionEvolutionExportRows() {
    const source=getConsumptionMode()==='range'?S.consumptionRangeMonthlyRows:S.consumptionAnalyticsRows;
    return (source||[]).map((r)=>({
      Mes:String(r.consumption_month||'').slice(0,7),Servicio:r.service_name,Producto:r.item_name,SKU:r.item_sku||'',Unidad:r.unit||'unidad',Tipo:consumptionItemClassification({materialId:r.material_id,itemName:r.item_name}).label,Cantidad:number(r.quantity),Precio_efectivo:number(r.quantity)>0?number(r.amount)/number(r.quantity):0,Gasto:number(r.amount),Pedidos:number(r.orders)
    })).sort((a,b)=>a.Mes.localeCompare(b.Mes)||String(a.Servicio).localeCompare(String(b.Servicio),'es'));
  }

  function exportConsumptionXlsx() {
    if(!window.XLSX) return toast('No se pudo cargar el generador de Excel. Revisá la conexión y volvé a intentar.','error');
    const data=buildConsumptionFullRankings();const a=buildConsumptionManagementAnalysis(data);
    if(!data.services.length&&!data.products.length) return toast('No hay datos de consumo para exportar.','error');
    buttonBusy(E.exportConsumptionXlsxButton,true,'Generando XLSX...');
    try{
      const wb=XLSX.utils.book_new();
      const summary=[
        ['ANÁLISIS DE CONSUMOS · CLEAN IT'],['Período',a.period],['Vista',E.consumptionAnalysisView?.selectedOptions?.[0]?.textContent||'Completo'],['Servicio',E.consumptionServiceFilter?.selectedOptions?.[0]?.textContent||'Todos'],
        [],['INDICADORES'],['Gasto total',a.total],['Pedidos entregados',a.totalOrders],['Gasto promedio por pedido',a.avgOrder],['Servicios con consumo',a.services.length],['Insumos distintos',a.productsByAmount.length],['Top 5 servicios - % gasto',a.top5ServicesShare/100],['Top 5 insumos - % gasto',a.top5ProductsShare/100],['Patrones recurrentes',a.recurrences.length],['Durables repetidos',a.durable.length],['Semidurables repetidos',a.semidurable.length],['Cantidad alta recurrente',a.highVolume.length],['Servicios prioridad alta',a.highPriority.length],['Servicios que explican 80% gasto',a.paretoServices],['Insumos que explican 80% gasto',a.paretoProducts],
        [],['HALLAZGOS CUALITATIVOS'],...a.findings.map((f,i)=>[i+1,f.title,f.detail,f.level])
      ];
      const wsSummary=XLSX.utils.aoa_to_sheet(summary);wsSummary['!cols']=[{wch:24},{wch:34},{wch:85},{wch:14}];XLSX.utils.book_append_sheet(wb,wsSummary,'Resumen');
      const priorityMap=new Map(a.priorities.map((r)=>[r.serviceId,r]));const serviceShares=consumptionCumulativeShares(a.services,a.total);const serviceRows=a.services.map((r,i)=>{const p=priorityMap.get(r.serviceId)||{};return{Ranking:i+1,Servicio:r.name,Prioridad:p.priority==='high'?'Alta':p.priority==='medium'?'Media':'Normal',Score_revision:p.score||0,Gasto:r.amount,Participacion:a.total?r.amount/a.total:0,Porcentaje_acumulado:serviceShares[i]/100,Pedidos:r.orders,Gasto_por_pedido:r.orders?r.amount/r.orders:0,Facturacion_mensual:p.billing||0,Consumo_sobre_facturacion_pct:p.billingShare==null?null:p.billingShare/100,Limite_operativo_pct:p.limitPercent?number(p.limitPercent)/100:null,Variacion_pct:r.variation==null?null:r.variation/100,Motivos:(p.reasons||[]).join(' · ')}});
      const wsS=XLSX.utils.json_to_sheet(serviceRows);wsS['!cols']=[{wch:8},{wch:42},{wch:12},{wch:12},{wch:16},{wch:14},{wch:11},{wch:18},{wch:18},{wch:22},{wch:20},{wch:14},{wch:70}];wsS['!autofilter']={ref:wsS['!ref']};XLSX.utils.book_append_sheet(wb,wsS,'Ranking servicios');
      const auditRows=a.priorities.map((r,i)=>({Ranking:i+1,Servicio:r.name,Prioridad:r.priority==='high'?'Alta':r.priority==='medium'?'Media':'Normal',Score:r.score,Gasto:r.amount,Gasto_mensual_equivalente:r.monthlyEquivalent,Facturacion_mensual:r.billing||0,Consumo_sobre_facturacion_pct:r.billingShare==null?null:r.billingShare/100,Limite_operativo_pct:number(r.limitPercent)/100,Variacion_pct:r.variation==null?null:r.variation/100,Durables_repetidos:r.durables,Semidurables_repetidos:r.semidurables,Volumen_alto:r.highVolume,Motivos:r.reasons.join(' · ')}));const wsA=XLSX.utils.json_to_sheet(auditRows);wsA['!cols']=[{wch:8},{wch:42},{wch:12},{wch:10},{wch:16},{wch:24},{wch:20},{wch:24},{wch:20},{wch:14},{wch:18},{wch:20},{wch:14},{wch:75}];if(wsA['!ref'])wsA['!autofilter']={ref:wsA['!ref']};XLSX.utils.book_append_sheet(wb,wsA,'Prioridad auditoria');
      const productShares=consumptionCumulativeShares(a.productsByAmount,a.total);const productRows=a.productsByAmount.map((r,i)=>({Ranking:i+1,Producto:r.name,SKU:r.sku||'',Tipo:consumptionItemClassification(r).label,Unidad:r.unit,Cantidad:r.quantity,Precio_efectivo:r.currentUnitPrice||0,Variacion_precio_pct:r.priceVariation==null?null:r.priceVariation/100,Gasto:r.amount,Participacion:a.total?r.amount/a.total:0,Porcentaje_acumulado:productShares[i]/100,Pedidos:r.orders,Servicios:r.serviceCount,Variacion_cantidad_pct:r.variation==null?null:r.variation/100}));
      const wsP=XLSX.utils.json_to_sheet(productRows);wsP['!cols']=[{wch:8},{wch:42},{wch:20},{wch:14},{wch:14},{wch:13},{wch:18},{wch:18},{wch:16},{wch:14},{wch:10},{wch:10},{wch:18}];wsP['!autofilter']={ref:wsP['!ref']};XLSX.utils.book_append_sheet(wb,wsP,'Ranking insumos');
      const recurrenceRows=a.recurrences.map((r)=>({Servicio:r.serviceName,Producto:r.itemName,SKU:r.sku||'',Unidad:r.unit,Patron:r.pattern,Tipo:consumptionItemClassification({materialId:r.materialId,itemName:r.itemName}).label,Durable:r.durableRepeat?'Sí':'No',Semidurable:r.semiDurableRepeat?'Sí':'No',Muy_frecuente:r.frequent?'Sí':'No',Cantidad_alta:r.highVolume?'Sí':'No',Meses_activos:r.activeMonths,Meses_analizados:r.periodMonths,Cantidad_acumulada:r.totalQuantity,Pedidos:r.totalOrders,Promedio_mes_activo:r.avgActiveQuantity,Gasto_acumulado:r.totalAmount,Ultimo_mes:r.lastMonth,Score:r.score}));
      const wsR=XLSX.utils.json_to_sheet(recurrenceRows);wsR['!cols']=[{wch:38},{wch:38},{wch:20},{wch:12},{wch:24},{wch:9},{wch:12},{wch:12},{wch:12},{wch:14},{wch:18},{wch:10},{wch:18},{wch:18},{wch:12},{wch:8}];if(wsR['!ref'])wsR['!autofilter']={ref:wsR['!ref']};XLSX.utils.book_append_sheet(wb,wsR,'Recurrencias');
      const detail=consumptionExportDetailRows();const wsD=XLSX.utils.json_to_sheet(detail);wsD['!cols']=[{wch:38},{wch:40},{wch:20},{wch:12},{wch:13},{wch:16},{wch:10},{wch:18},{wch:18},{wch:18},{wch:18}];if(wsD['!ref'])wsD['!autofilter']={ref:wsD['!ref']};XLSX.utils.book_append_sheet(wb,wsD,'Detalle servicio-insumo');
      const evolution=consumptionEvolutionExportRows();const wsE=XLSX.utils.json_to_sheet(evolution);wsE['!cols']=[{wch:12},{wch:38},{wch:40},{wch:20},{wch:12},{wch:15},{wch:13},{wch:18},{wch:16},{wch:10}];if(wsE['!ref'])wsE['!autofilter']={ref:wsE['!ref']};XLSX.utils.book_append_sheet(wb,wsE,'Evolucion mensual');
      const stamp=new Date().toISOString().slice(0,10).replaceAll('-','');XLSX.writeFile(wb,`Analisis_Consumos_CleanIt_${stamp}.xlsx`);toast('Excel de consumos generado.','success');
    }catch(error){console.error(error);toast(error.message||'No se pudo generar el Excel.','error');}finally{buttonBusy(E.exportConsumptionXlsxButton,false);}
  }

  function exportConsumptionPdf() {
    if(!window.jspdf?.jsPDF) return toast('No se pudo cargar el generador de PDF. Revisá la conexión y volvé a intentar.','error');
    const data=buildConsumptionFullRankings();const a=buildConsumptionManagementAnalysis(data);
    if(!data.services.length&&!data.products.length) return toast('No hay datos de consumo para exportar.','error');
    buttonBusy(E.exportConsumptionPdfButton,true,'Generando PDF...');
    try{
      const {jsPDF}=window.jspdf;const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),mx=10,bottom=11,cw=W-mx*2;let y=10;
      const font=(style='normal',size=8)=>{doc.setFont('helvetica',style);doc.setFontSize(size);};
      const footer=()=>{const pages=doc.internal.getNumberOfPages();for(let p=1;p<=pages;p++){doc.setPage(p);font('normal',6.5);doc.setTextColor(120);doc.text(`Clean It · Análisis de consumos · Página ${p}/${pages}`,mx,H-5);doc.text(pdfSafeText(new Date().toLocaleString('es-AR')),W-mx,H-5,{align:'right'});doc.setTextColor(0);}};
      const newPage=()=>{doc.addPage();y=10;};const ensure=(h)=>{if(y+h>H-bottom)newPage();};
      const title=(text)=>{ensure(10);font('bold',11);doc.setTextColor(25);doc.text(pdfSafeText(text),mx,y);y+=6;doc.setDrawColor(220);doc.line(mx,y,W-mx,y);y+=4;};
      const table=(section,cols,rows)=>{title(section);const head=7;const drawHead=()=>{doc.setFillColor(242,246,251);doc.rect(mx,y,cw,head,'F');font('bold',6.5);doc.setTextColor(75);cols.forEach(c=>doc.text(pdfSafeText(c.label),c.align==='right'?c.x+c.w-1.5:c.x+1.5,y+4.6,{align:c.align==='right'?'right':'left'}));doc.setTextColor(0);y+=head;};drawHead();rows.forEach(row=>{const cells=cols.map(c=>doc.splitTextToSize(pdfSafeText(row[c.key]??'—'),c.w-3));const lines=Math.max(1,...cells.map(v=>v.length));const rh=Math.max(6,lines*3+2);if(y+rh>H-bottom){newPage();drawHead();}font('normal',6.7);cells.forEach((arr,i)=>{const c=cols[i];doc.text(arr,c.align==='right'?c.x+c.w-1.5:c.x+1.5,y+3.8,{align:c.align==='right'?'right':'left'});});doc.setDrawColor(235);doc.line(mx,y+rh,W-mx,y+rh);y+=rh;});y+=5;};
      doc.setFillColor(13,110,253);doc.roundedRect(mx,y,12,12,2,2,'F');font('bold',8);doc.setTextColor(255);doc.text('CI',mx+6,y+7.8,{align:'center'});doc.setTextColor(0);font('bold',16);doc.text('ANÁLISIS DE CONSUMOS',mx+17,y+5);font('normal',8);doc.setTextColor(100);doc.text(pdfSafeText(`Clean It · ${a.period}`),mx+17,y+10);doc.setTextColor(0);y+=18;
      font('bold',8);doc.text(`Gasto: ${pdfMoney(a.total)}`,mx,y);doc.text(`Pedidos: ${formatQty(a.totalOrders)}`,mx+50,y);doc.text(`Gasto/pedido: ${pdfMoney(a.avgOrder)}`,mx+83,y);doc.text(`Servicios: ${a.services.length}`,mx+140,y);doc.text(`Insumos: ${a.productsByAmount.length}`,mx+174,y);doc.text(`Recurrencias: ${a.recurrences.length}`,mx+207,y);doc.text(`Durables: ${a.durable.length}`,mx+248,y);y+=7;
      font('normal',7.2);doc.text(`Top 5 servicios: ${formatPercent(a.top5ServicesShare)} · Top 5 insumos: ${formatPercent(a.top5ProductsShare)} · Prioridad alta: ${a.highPriority.length} servicios · Pareto 80%: ${a.paretoServices} servicios / ${a.paretoProducts} insumos`,mx,y);y+=8;
      ensure(8);font('normal',7.5);doc.setTextColor(80);doc.text(pdfSafeText('Criterio: solo pedidos ENTREGADOS. Pedidos pendientes/en preparación/enviados NO integran estos importes ni los porcentajes Pareto.'),mx,y);y+=5;doc.setTextColor(0);
      title('Conclusiones cualitativas');a.findings.forEach((f,i)=>{const lines=doc.splitTextToSize(pdfSafeText(`${i+1}. ${f.title}: ${f.detail}`),cw-4);ensure(lines.length*3.6+2);font(f.level==='danger'||f.level==='warning'?'bold':'normal',7.2);doc.text(lines,mx+2,y);y+=lines.length*3.6+2;});y+=3;
      if(a.topService){
        const breakdown=consumptionConfirmedMonthlyService(a.topService.serviceId,a.topService.amount);
        if(breakdown.reconciled&&breakdown.rows.length){
          const topName=a.topService.name;
          const monthlyCols=[{key:'month',label:'MES CONTABILIZADO',x:mx,w:61},{key:'amount',label:'GASTO ENTREGADO',x:mx+61,w:53,align:'right'},{key:'share',label:'% DEL SERVICIO',x:mx+114,w:44,align:'right'},{key:'note',label:'REFERENCIA',x:mx+158,w:118}];
          table(`Desglose mensual del servicio de mayor gasto: ${topName}`,monthlyCols,breakdown.rows.map(r=>({month:monthLabel(r.month),amount:formatCurrency(r.amount),share:formatPercent(a.topService.amount>0?r.amount/a.topService.amount*100:0),note:breakdown.peak&&r.month===breakdown.peak.month?'Mes de mayor consumo confirmado':''})));
          ensure(8);font('normal',7);doc.setTextColor(95);doc.text(pdfSafeText('Mes contable = fecha de entrega registrada en el sistema; no necesariamente coincide con la fecha de creación del pedido.'),mx,y);y+=6;doc.setTextColor(0);
        }else{ensure(8);font('normal',7);doc.text(pdfSafeText('Detalle mensual del servicio líder no disponible o no conciliado con el ranking. Revisar histórico de pedidos entregados.'),mx,y);y+=6;}
      }
      const svcCols=[{key:'rank',label:'#',x:mx,w:8},{key:'name',label:'SERVICIO',x:mx+8,w:75},{key:'amount',label:'GASTO ENTREGADO',x:mx+83,w:34,align:'right'},{key:'share',label:'% TOTAL',x:mx+117,w:23,align:'right'},{key:'cumulative',label:'% ACUM.',x:mx+140,w:25,align:'right'},{key:'orders',label:'PEDIDOS',x:mx+165,w:19,align:'right'},{key:'avg',label:'GASTO/PED.',x:mx+184,w:39,align:'right'},{key:'variation',label:'EVOLUCIÓN',x:mx+223,w:34,align:'right'}];
      const svcShares=consumptionCumulativeShares(a.services,a.total);
      table('Ranking completo de servicios · entregados',svcCols,a.services.map((r,i)=>({rank:i+1,name:r.name,amount:formatCurrency(r.amount),share:formatPercent(a.total?r.amount/a.total*100:0),cumulative:formatPercent(svcShares[i]),orders:formatQty(r.orders),avg:formatCurrency(r.orders?r.amount/r.orders:0),variation:r.variation==null?'Sin ref.':formatSignedPercent(r.variation)})));
      const prodCols=[{key:'rank',label:'#',x:mx,w:8},{key:'name',label:'INSUMO',x:mx+8,w:75},{key:'qty',label:'CANTIDAD',x:mx+83,w:31,align:'right'},{key:'amount',label:'GASTO',x:mx+114,w:34,align:'right'},{key:'share',label:'% TOTAL',x:mx+148,w:23,align:'right'},{key:'cumulative',label:'% ACUM.',x:mx+171,w:25,align:'right'},{key:'orders',label:'PEDIDOS',x:mx+196,w:19,align:'right'},{key:'services',label:'SERVICIOS',x:mx+215,w:23,align:'right'},{key:'variation',label:'EVOLUCIÓN',x:mx+238,w:33,align:'right'}];
      const productShares=consumptionCumulativeShares(a.productsByAmount,a.total);
      table('Ranking completo de insumos · entregados',prodCols,a.productsByAmount.map((r,i)=>({rank:i+1,name:`${r.name}${r.sku?` · ${r.sku}`:''}`,qty:`${formatQty(r.quantity)} ${r.unit}`,amount:formatCurrency(r.amount),share:formatPercent(a.total?r.amount/a.total*100:0),cumulative:formatPercent(productShares[i]),orders:formatQty(r.orders),services:formatQty(r.serviceCount),variation:r.variation==null?'Sin ref.':formatSignedPercent(r.variation)})));
      if(a.recurrences.length){const recCols=[{key:'service',label:'SERVICIO',x:mx,w:57},{key:'product',label:'INSUMO',x:mx+57,w:62},{key:'pattern',label:'PATRÓN',x:mx+119,w:42},{key:'months',label:'MESES',x:mx+161,w:22,align:'right'},{key:'qty',label:'CANT.',x:mx+183,w:32,align:'right'},{key:'orders',label:'PEDIDOS',x:mx+215,w:22,align:'right'},{key:'amount',label:'GASTO',x:mx+237,w:36,align:'right'}];table('Patrones recurrentes y posibles fugas',recCols,a.recurrences.map(r=>({service:r.serviceName,product:r.itemName,pattern:r.pattern,months:`${r.activeMonths}/${r.periodMonths}`,qty:`${formatQty(r.totalQuantity)} ${r.unit}`,orders:formatQty(r.totalOrders),amount:formatCurrency(r.totalAmount)})));}
      footer();const stamp=new Date().toISOString().slice(0,10).replaceAll('-','');doc.save(`Analisis_Consumos_CleanIt_${stamp}.pdf`);toast('PDF de consumos generado.','success');
    }catch(error){console.error(error);toast(error.message||'No se pudo generar el PDF.','error');}finally{buttonBusy(E.exportConsumptionPdfButton,false);}
  }

  function currentServiceProductRows(serviceId) {
    const mode=getConsumptionMode(),rows=mode==='range'?S.consumptionRangeRows:S.consumptionRows;
    return rows.filter((r)=>r.service_id===serviceId&&number(mode==='range'?r.range_amount:r.month_amount)>0).map((r)=>({materialKey:consumptionMaterialIdentity(r),materialId:r.material_id||null,name:r.item_name,sku:r.item_sku||'',unit:r.unit||'unidad',quantity:number(mode==='range'?r.range_quantity:r.month_quantity),amount:number(mode==='range'?r.range_amount:r.month_amount),orders:number(mode==='range'?r.range_orders:r.month_orders),classification:consumptionItemClassification({materialId:r.material_id,itemName:r.item_name}).key})).sort((a,b)=>b.amount-a.amount);
  }

  function renderConsumptionServiceProductBreakdown(serviceId) {
    if(!E.consumptionServiceProductBreakdownBody)return;const rows=currentServiceProductRows(serviceId),total=rows.reduce((sum,r)=>sum+r.amount,0);E.consumptionServiceProductBreakdownCaption.textContent=`${consumptionPeriodLabel()} · ${rows.length} insumos`;
    E.consumptionServiceProductBreakdownBody.innerHTML=rows.map((r,i)=>`<tr><td>${i+1}</td><td><strong>${eh(r.name)}</strong>${r.sku?`<small class="d-block text-secondary">SKU ${eh(r.sku)}</small>`:''}</td><td>${consumptionClassificationBadge(r)}</td><td>${formatQty(r.quantity)} ${eh(r.unit)}</td><td>${formatQty(r.orders)}</td><td><strong>${eh(formatCurrency(r.amount))}</strong></td><td>${total>0?formatPercent(r.amount/total*100):'0%'}</td><td><button type="button" class="btn btn-sm btn-outline-primary" data-consumption-product-history="${ea(r.materialKey)}" data-consumption-product-name="${ea(r.name)}" data-consumption-product-service="${ea(serviceId)}">Evolución</button></td></tr>`).join('')||'<tr><td colspan="8" class="text-center text-secondary py-4">Sin consumo para este servicio en el período analizado.</td></tr>';
  }

  async function openConsumptionProductHistory(materialKey,itemName,serviceId='') {
    if(!isFullAdmin()||!materialKey)return;
    S.consumptionProductHistoryKey=materialKey;S.consumptionProductHistoryName=itemName||'Insumo';S.consumptionProductHistoryServiceId=serviceId||'';
    E.consumptionProductHistoryTitle.textContent=S.consumptionProductHistoryName;
    const options=['<option value="">Todos los servicios</option>',...S.services.slice().sort((a,b)=>a.name.localeCompare(b.name,'es')).map((s)=>`<option value="${ea(s.id)}">${eh(s.name)}</option>`)].join('');
    E.consumptionProductHistoryService.innerHTML=options;E.consumptionProductHistoryService.value=S.consumptionProductHistoryServiceId;
    E.consumptionProductHistoryMonths.value='24';M.consumptionProductHistory.show();await loadConsumptionProductHistory();
  }

  async function loadConsumptionProductHistory() {
    const materialKey=S.consumptionProductHistoryKey;if(!materialKey)return;
    E.consumptionProductHistoryLoading.classList.remove('d-none');E.consumptionProductHistoryContent.classList.add('d-none');E.consumptionProductHistoryError.classList.add('d-none');
    try{
      const months=Math.max(3,Math.min(60,Number(E.consumptionProductHistoryMonths.value||24)));
      const until=getConsumptionMode()==='range'?String(E.consumptionRangeEnd.value||dateInputValue(new Date())).slice(0,7):(E.consumptionMonth.value||monthInputValue(new Date()));
      const {data,error}=await S.sb.rpc('admin_consumption_analytics',{p_until_month:`${until}-01`,p_months:months,p_service_id:S.consumptionProductHistoryServiceId||null});if(error)throw error;
      const rows=(data||[]).filter((r)=>r.material_key===materialKey);renderConsumptionProductHistory(rows,months,until);
    }catch(error){console.error(error);E.consumptionProductHistoryLoading.classList.add('d-none');E.consumptionProductHistoryError.textContent=consumptionErrorMessage(error);E.consumptionProductHistoryError.classList.remove('d-none');}
  }

  function renderConsumptionProductHistory(rows,months,untilMonth) {
    const monthKeys=previousMonthKeys(untilMonth,months),monthly=new Map(monthKeys.map((k)=>[k,{quantity:0,amount:0,orders:0,services:new Set()}])),services=new Map();let unit='unidad',sku='',materialId=null;
    rows.forEach((r)=>{const k=String(r.consumption_month).slice(0,7);if(!monthly.has(k))return;unit=r.unit||unit;sku=r.item_sku||sku;materialId=r.material_id||materialId;const b=monthly.get(k);b.quantity+=number(r.quantity);b.amount+=number(r.amount);b.orders+=number(r.orders);b.services.add(r.service_id);if(!services.has(r.service_id))services.set(r.service_id,{name:r.service_name,quantity:0,amount:0,orders:0});const sr=services.get(r.service_id);sr.quantity+=number(r.quantity);sr.amount+=number(r.amount);sr.orders+=number(r.orders);});
    const series=monthKeys.map((k)=>{const b=monthly.get(k);return{key:k,...b,serviceCount:b.services.size,price:b.quantity>0?b.amount/b.quantity:0};}),totalQty=series.reduce((sum,r)=>sum+r.quantity,0),totalAmount=series.reduce((sum,r)=>sum+r.amount,0),active=series.filter((r)=>r.quantity>0),avgQty=active.length?totalQty/active.length:0,maxQty=Math.max(0,...series.map((r)=>r.quantity)),current=series[series.length-1]||{quantity:0,amount:0,price:0},prev=series[series.length-2]||{quantity:0,amount:0,price:0},qtyVar=prev.quantity>0?(current.quantity-prev.quantity)/prev.quantity*100:null,priceVar=prev.price>0?(current.price-prev.price)/prev.price*100:null,spendVar=prev.amount>0?(current.amount-prev.amount)/prev.amount*100:null;
    const quantityEffect=prev.price>0?(current.quantity-prev.quantity)*prev.price:0,priceEffect=prev.price>0?(current.price-prev.price)*current.quantity:0;const classification=consumptionItemClassification({materialId,itemName:S.consumptionProductHistoryName});
    E.consumptionProductHistorySubtitle.textContent=`${sku?`SKU ${sku} · `:''}${unit} · ${S.consumptionProductHistoryServiceId?(S.services.find((s)=>s.id===S.consumptionProductHistoryServiceId)?.name||'Servicio'):'Todos los servicios'}`;E.consumptionProductClassification.innerHTML=`${consumptionClassificationBadge({materialId,itemName:S.consumptionProductHistoryName})}<span class="text-secondary small ms-2">Clasificación automática para priorizar recurrencias y vida útil.</span>`;
    E.consumptionProductCurrentQty.textContent=`${formatQty(current.quantity)} ${unit}`;E.consumptionProductCurrentPrice.textContent=current.price>0?formatCurrency(current.price):'—';E.consumptionProductQtyVariation.innerHTML=consumptionVariationBadge(qtyVar);E.consumptionProductPriceVariation.innerHTML=consumptionVariationBadge(priceVar);
    let driver='Sin una base comparable suficiente para explicar el cambio del último mes.';if(spendVar!=null){const parts=[];if(Math.abs(quantityEffect)>=1)parts.push(`efecto cantidad ${quantityEffect>=0?'+':''}${formatCurrency(quantityEffect)}`);if(Math.abs(priceEffect)>=1)parts.push(`efecto precio ${priceEffect>=0?'+':''}${formatCurrency(priceEffect)}`);driver=`El gasto cambió ${formatSignedPercent(spendVar)}. ${parts.length?`Descomposición aproximada: ${parts.join(' · ')}.`:''} ${Math.abs(number(qtyVar))>Math.abs(number(priceVar))?'El movimiento está explicado principalmente por cantidad.':'El precio tiene un peso relevante en el cambio.'}`;}
    E.consumptionProductDriverInsight.innerHTML=`<div><i class="bi bi-diagram-3-fill"></i></div><div><strong>Qué está explicando el gasto</strong><p>${eh(driver)} ${classification.key==='durable'?'Al ser durable, una reposición frecuente merece validación de pérdida, rotura o asignación.':classification.key==='semidurable'?'Al ser semidurable, conviene contrastar frecuencia con vida útil esperada.':''}</p></div>`;
    E.consumptionProductHistoryTotalQty.textContent=`${formatQty(totalQty)} ${unit}`;E.consumptionProductHistoryTotalAmount.textContent=formatCurrency(totalAmount);E.consumptionProductHistoryAverage.textContent=`${formatQty(avgQty)} ${unit}`;E.consumptionProductHistoryMax.textContent=`${formatQty(maxQty)} ${unit}`;
    E.consumptionProductQuantityChart.innerHTML=consumptionMiniColumns(series,'quantity',(r)=>`${formatQty(r.quantity)} ${unit}`);E.consumptionProductAmountChart.innerHTML=consumptionMiniColumns(series,'amount',(r)=>formatCurrency(r.amount));E.consumptionProductPriceChart.innerHTML=consumptionMiniColumns(series,'price',(r)=>r.price>0?formatCurrency(r.price):'Sin consumo');
    E.consumptionProductHistoryBody.innerHTML=series.slice().reverse().map((r)=>{const p=series.find((x)=>x.key===previousMonthKey(r.key)),qVar=p&&p.quantity>0?(r.quantity-p.quantity)/p.quantity*100:null,pVar=p&&p.price>0?(r.price-p.price)/p.price*100:null,aVar=p&&p.amount>0?(r.amount-p.amount)/p.amount*100:null;return`<tr><td><strong>${eh(monthLabel(r.key))}</strong></td><td>${formatQty(r.quantity)} ${eh(unit)}</td><td>${r.price>0?eh(formatCurrency(r.price)):'—'}</td><td><strong>${eh(formatCurrency(r.amount))}</strong></td><td>${formatQty(r.orders)}</td><td>${formatQty(r.serviceCount)}</td><td>${consumptionVariationBadge(qVar)}</td><td>${consumptionVariationBadge(pVar)}</td><td>${consumptionVariationBadge(aVar)}</td></tr>`;}).join('');
    const serviceRows=[...services.entries()].map(([id,r])=>({id,...r})).sort((a,b)=>b.amount-a.amount);E.consumptionProductServicesBody.innerHTML=serviceRows.map((r,i)=>`<tr><td>${i+1}</td><td><strong>${eh(r.name)}</strong></td><td>${formatQty(r.quantity)} ${eh(unit)}</td><td>${formatQty(r.orders)}</td><td><strong>${eh(formatCurrency(r.amount))}</strong></td><td>${totalAmount>0?formatPercent(r.amount/totalAmount*100):'0%'}</td><td><button class="btn btn-sm btn-outline-secondary" type="button" data-consumption-service-history="${ea(r.id)}">Servicio</button></td></tr>`).join('')||'<tr><td colspan="7" class="text-center text-secondary py-4">Sin servicios con consumo.</td></tr>';E.consumptionProductHistoryLoading.classList.add('d-none');E.consumptionProductHistoryContent.classList.remove('d-none');
  }

  function consumptionMiniColumns(series,field,labelFn) {
    const max=Math.max(1,...series.map((r)=>number(r[field])));const compact=(value)=>field==='amount'||field==='price'?compactCurrency(value):formatQty(value);return `<div class="consumption-product-history-columns">${series.map((r)=>`<div class="consumption-product-history-column" title="${ea(`${monthLabel(r.key)}: ${labelFn(r)}`)}"><div>${eh(compact(r[field]))}</div><span style="height:${Math.max(number(r[field])>0?4:1,number(r[field])/max*100).toFixed(1)}%"></span><small>${eh(shortMonthLabel(r.key))}</small></div>`).join('')}</div>`;
  }

  function filteredConsumptionRows() {
    const query=normalize(E.consumptionSearch?.value);const source=getConsumptionMode()==='range'?S.consumptionRangeRows:S.consumptionRows;
    return source.filter((row)=>!query||normalize(`${row.item_name} ${row.item_sku||''} ${row.service_name} ${row.unit||''}`).includes(query));
  }

  function consumptionSignal(currentValue, baselineValue, activeMonths) {
    const current = number(currentValue);
    const baseline = number(baselineValue);
    const months = number(activeMonths);
    if (months <= 0 || baseline <= 0) return current > 0 ? 'new' : 'none';
    const ratio = current / baseline;
    if (ratio > 1.2) return 'high';
    if (ratio < 0.8) return 'low';
    return 'normal';
  }

  function consumptionVariation(currentValue, baselineValue, activeMonths) {
    const baseline = number(baselineValue);
    if (number(activeMonths) <= 0 || baseline <= 0) return null;
    return ((number(currentValue) - baseline) / baseline) * 100;
  }

  function consumptionVariationBadge(variation) {
    if (variation == null || !Number.isFinite(variation)) return '<span class="consumption-variation is-stable">Sin referencia</span>';
    const rounded = Math.round(variation * 10) / 10;
    const cls = rounded > 5 ? 'is-up' : (rounded < -5 ? 'is-down' : 'is-stable');
    const icon = rounded > 5 ? 'bi-arrow-up-right' : (rounded < -5 ? 'bi-arrow-down-right' : 'bi-dash');
    const prefix = rounded > 0 ? '+' : '';
    return `<span class="consumption-variation ${cls}"><i class="bi ${icon}"></i>${eh(`${prefix}${rounded.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`)}</span>`;
  }

  function consumptionSignalBadge(signal) {
    const config = {
      high: ['Alto', 'bi-exclamation-triangle-fill'],
      low: ['Bajo', 'bi-arrow-down-circle-fill'],
      normal: ['Habitual', 'bi-check-circle-fill'],
      new: ['Nuevo', 'bi-stars'],
      none: ['Sin datos', 'bi-dash-circle']
    }[signal] || ['Sin datos', 'bi-dash-circle'];
    return `<span class="consumption-signal ${ea(signal)}"><i class="bi ${config[1]}"></i>${eh(config[0])}</span>`;
  }

  function consumptionMeter(currentValue, baselineValue, signal) {
    const current = number(currentValue);
    const baseline = number(baselineValue);
    const ratio = baseline > 0 ? current / baseline : (current > 0 ? 1 : 0);
    const width = Math.max(0, Math.min(100, ratio * 62.5));
    const cls = signal === 'high' ? 'is-high' : (signal === 'low' ? 'is-low' : '');
    return `<div class="consumption-meter ${cls}" title="${ea(baseline > 0 ? `Consumo frente al promedio de tres meses: ${formatPercent(ratio * 100)}` : 'Sin promedio histórico suficiente')}"><span style="width:${width.toFixed(2)}%"></span></div>`;
  }

  async function openConsumptionHistory(serviceId, materialKey) {
    if (!isFullAdmin()) return;
    const row = (getConsumptionMode()==='range'?S.consumptionRangeRows:S.consumptionRows).find((item) => item.service_id === serviceId && item.material_key === materialKey);
    if (!row) return;

    S.consumptionHistoryContext = row;
    E.consumptionHistoryTitle.textContent = row.item_name;
    const untilMonth=getConsumptionMode()==='range'?String(E.consumptionRangeEnd.value).slice(0,7):(E.consumptionMonth.value||monthInputValue(new Date()));
    E.consumptionHistorySubtitle.textContent = `${row.service_name} · ${row.item_sku ? `SKU ${row.item_sku} · ` : ''}${row.unit || 'unidad'} · 12 meses hasta ${monthLabel(untilMonth)}`;
    E.consumptionHistoryLoading.classList.remove('d-none');
    E.consumptionHistoryContent.classList.add('d-none');
    E.consumptionHistoryError.classList.add('d-none');
    E.consumptionHistoryError.textContent = '';
    M.consumptionHistory.show();

    try {
      const { data, error } = await S.sb.rpc('admin_consumption_history', {
        p_service_id: serviceId,
        p_material_key: materialKey,
        p_until_month: `${untilMonth}-01`,
        p_months: 12
      });
      if (error) throw error;
      renderConsumptionHistory(data || [], row);
    } catch (error) {
      console.error(error);
      E.consumptionHistoryLoading.classList.add('d-none');
      E.consumptionHistoryError.textContent = consumptionErrorMessage(error);
      E.consumptionHistoryError.classList.remove('d-none');
    }
  }

  function renderConsumptionHistory(rows, context) {
    const totalQty = rows.reduce((sum, row) => sum + number(row.quantity), 0);
    const totalAmount = rows.reduce((sum, row) => sum + number(row.amount), 0);
    const maxQty = Math.max(0, ...rows.map((row) => number(row.quantity)));
    const average = rows.length ? totalQty / rows.length : 0;

    E.consumptionHistoryTotal.textContent = `${formatQty(totalQty)} ${context.unit || 'unidad'}`;
    E.consumptionHistoryAverage.textContent = `${formatQty(average)} ${context.unit || 'unidad'}`;
    E.consumptionHistoryMax.textContent = `${formatQty(maxQty)} ${context.unit || 'unidad'}`;
    E.consumptionHistoryAmount.textContent = formatCurrency(totalAmount);
    E.consumptionHistoryBars.innerHTML = rows.map((row) => {
      const qty = number(row.quantity);
      const width = maxQty > 0 ? Math.max(qty > 0 ? 3 : 0, qty / maxQty * 100) : 0;
      return `<div class="consumption-history-row">
        <div class="consumption-history-month">${eh(monthLabelFromDate(row.consumption_month))}</div>
        <div class="consumption-history-track"><span style="width:${width.toFixed(2)}%"></span></div>
        <div class="consumption-history-qty">${formatQty(qty)} ${eh(context.unit || 'unidad')}</div>
        <div class="consumption-history-amount">${formatQty(row.orders)} pedidos · ${eh(formatCurrency(row.amount))}</div>
      </div>`;
    }).join('') || '<div class="consumption-empty">No hay información histórica.</div>';
    E.consumptionHistoryLoading.classList.add('d-none');
    E.consumptionHistoryContent.classList.remove('d-none');
  }

  async function openConsumptionServiceHistory(serviceId) {
    if(!isFullAdmin()||!serviceId)return;S.consumptionServiceHistoryId=serviceId;const service=S.services.find((s)=>s.id===serviceId);E.consumptionServiceHistoryTitle.textContent=service?.name||'Servicio';E.consumptionServiceHistorySubtitle.textContent=`Evolución mensual · ${consumptionPeriodLabel()}`;E.consumptionServiceHistoryMonths.value='24';renderConsumptionServiceProductBreakdown(serviceId);M.consumptionServiceHistory.show();await loadConsumptionServiceHistory();
  }

  async function loadConsumptionServiceHistory() {
    const serviceId=S.consumptionServiceHistoryId;if(!serviceId)return;E.consumptionServiceHistoryLoading.classList.remove('d-none');E.consumptionServiceHistoryContent.classList.add('d-none');E.consumptionServiceHistoryError.classList.add('d-none');
    try{
      const requested=Math.max(3,Math.min(60,Number(E.consumptionServiceHistoryMonths.value||24)));const until=getConsumptionMode()==='range'?String(E.consumptionRangeEnd.value||dateInputValue(new Date())).slice(0,7):(E.consumptionMonth.value||monthInputValue(new Date()));
      const [historyResult,analyticsResult]=await Promise.all([S.sb.rpc('admin_consumption_service_history',{p_service_id:serviceId,p_months:60}),S.sb.rpc('admin_consumption_analytics',{p_until_month:`${until}-01`,p_months:requested,p_service_id:serviceId})]);if(historyResult.error)throw historyResult.error;if(analyticsResult.error)throw analyticsResult.error;
      const keys=new Set(previousMonthKeys(until,requested));const history=(historyResult.data||[]).filter((r)=>keys.has(String(r.consumption_month).slice(0,7)));renderConsumptionServiceHistory(history,analyticsResult.data||[],until);
    }catch(error){console.error(error);E.consumptionServiceHistoryLoading.classList.add('d-none');E.consumptionServiceHistoryError.textContent=consumptionErrorMessage(error);E.consumptionServiceHistoryError.classList.remove('d-none');}
  }

  function renderConsumptionServiceHistory(rows,analyticsRows,untilMonth) {
    const sorted=[...rows].sort((a,b)=>String(a.consumption_month).localeCompare(String(b.consumption_month))),total=sorted.reduce((sum,r)=>sum+number(r.amount),0),active=sorted.filter((r)=>number(r.amount)>0),avg=active.length?total/active.length:0,max=Math.max(0,...sorted.map((r)=>number(r.amount))),orders=sorted.reduce((sum,r)=>sum+number(r.orders),0),current=sorted.find((r)=>String(r.consumption_month).slice(0,7)===untilMonth)||sorted[sorted.length-1]||{amount:0,orders:0,products:0};
    const prevKeys=previousMonthKeys(untilMonth,4).slice(0,3),previous3=sorted.filter((r)=>prevKeys.includes(String(r.consumption_month).slice(0,7))),prevAvg=previous3.length?previous3.reduce((sum,r)=>sum+number(r.amount),0)/3:0,vsAvg=prevAvg>0?(number(current.amount)-prevAvg)/prevAvg*100:null;
    const service=S.services.find((s)=>s.id===S.consumptionServiceHistoryId)||{},billing=number(service.monthly_billing),share=billing>0?number(current.amount)/billing*100:null,priority=buildConsumptionServicePriorities(buildConsumptionFullRankings()).find((r)=>r.serviceId===S.consumptionServiceHistoryId);
    E.consumptionServiceHistoryCurrent.textContent=formatCurrency(current.amount);E.consumptionServiceHistoryVsAverage.innerHTML=consumptionVariationBadge(vsAvg);E.consumptionServiceHistoryBudgetShare.textContent=share==null?'Sin facturación':formatPercent(share);E.consumptionServiceHistoryReviewScore.textContent=`${priority?.score||0}/100`;
    const reasons=priority?.reasons?.slice(0,4)||[];E.consumptionServiceHistoryInsight.innerHTML=`<div><i class="bi ${priority?.priority==='high'?'bi-exclamation-octagon-fill':priority?.priority==='medium'?'bi-exclamation-triangle-fill':'bi-check-circle-fill'}"></i></div><div><strong>${priority?.priority==='high'?'Prioridad alta de revisión':priority?.priority==='medium'?'Prioridad media de revisión':'Comportamiento dentro de parámetros'}</strong><p>${eh(reasons.join(' · ')||'No se detectan señales relevantes con los umbrales actuales.')} ${share==null?'El servicio no tiene facturación mensual configurada, por lo que no puede evaluarse el % de insumos sobre facturación.':`Consumo del mes: ${formatPercent(share)} de la facturación; límite operativo configurado: ${formatPercent(service.budget_limit_percent||5)}.`}</p></div>`;
    E.consumptionServiceHistoryTotal.textContent=formatCurrency(total);E.consumptionServiceHistoryAverage.textContent=formatCurrency(avg);E.consumptionServiceHistoryMax.textContent=formatCurrency(max);E.consumptionServiceHistoryOrders.textContent=formatQty(orders);
    E.consumptionServiceHistoryBars.innerHTML=consumptionServiceColumns(sorted,'amount',(r)=>compactCurrency(r.amount),(r)=>formatCurrency(r.amount));E.consumptionServiceOrdersChart.innerHTML=consumptionServiceColumns(sorted,'orders',(r)=>formatQty(r.orders),(r)=>`${formatQty(r.orders)} pedidos`);
    E.consumptionServiceHistoryBody.innerHTML=sorted.slice().reverse().map((r)=>{const prev=sorted.find((x)=>String(x.consumption_month).slice(0,7)===previousMonthKey(String(r.consumption_month).slice(0,7))),variation=prev&&number(prev.amount)>0?(number(r.amount)-number(prev.amount))/number(prev.amount)*100:null;return`<tr><td><strong>${eh(monthLabelFromDate(r.consumption_month))}</strong></td><td>${formatQty(r.orders)}</td><td>${formatQty(r.products)}</td><td><strong>${eh(formatCurrency(r.amount))}</strong></td><td>${eh(formatCurrency(number(r.orders)>0?number(r.amount)/number(r.orders):0))}</td><td>${consumptionVariationBadge(variation)}</td></tr>`;}).join('')||'<tr><td colspan="6" class="text-center text-secondary py-4">Sin información histórica.</td></tr>';
    renderConsumptionServiceMonthlyProducts(analyticsRows,untilMonth);E.consumptionServiceHistoryLoading.classList.add('d-none');E.consumptionServiceHistoryContent.classList.remove('d-none');
  }

  function consumptionServiceColumns(rows,field,valueFn,titleFn) {
    const max=Math.max(1,...rows.map((r)=>number(r[field])));return rows.map((r)=>`<div class="consumption-service-history-column" title="${ea(`${monthLabelFromDate(r.consumption_month)}: ${titleFn(r)}`)}"><div>${eh(valueFn(r))}</div><span style="height:${Math.max(number(r[field])>0?5:1,number(r[field])/max*100).toFixed(1)}%"></span><small>${eh(shortMonthLabel(String(r.consumption_month).slice(0,7)))}</small></div>`).join('')||'<div class="consumption-empty">No hay consumos históricos para este servicio.</div>';
  }

  function renderConsumptionServiceMonthlyProducts(rows,untilMonth) {
    if(!E.consumptionServiceMonthlyProductBody)return;const keys=previousMonthKeys(untilMonth,4),map=new Map();(rows||[]).forEach((r)=>{const key=consumptionMaterialIdentity(r);if(!map.has(key))map.set(key,{materialKey:key,materialId:r.material_id||null,name:r.item_name,sku:r.item_sku||'',unit:r.unit||'unidad',months:new Map(keys.map((k)=>[k,{quantity:0,amount:0}]))});const item=map.get(key),month=String(r.consumption_month).slice(0,7);if(item.months.has(month)){const b=item.months.get(month);b.quantity+=number(r.quantity);b.amount+=number(r.amount);}});
    const items=[...map.values()].map((item)=>{const vals=keys.map((k)=>item.months.get(k)||{quantity:0,amount:0}),current=vals[3],prev=vals[2],price=current.quantity>0?current.amount/current.quantity:0,prevPrice=prev.quantity>0?prev.amount/prev.quantity:0;return{...item,vals,current,price,priceVariation:prevPrice>0?(price-prevPrice)/prevPrice*100:null};}).filter((r)=>r.vals.some((v)=>v.quantity>0)).sort((a,b)=>b.current.amount-a.current.amount||b.current.quantity-a.current.quantity);
    E.consumptionServiceMonthlyProductBody.innerHTML=items.map((r)=>`<tr><td><strong>${eh(r.name)}</strong>${r.sku?`<small class="d-block text-secondary">${eh(r.sku)}</small>`:''}</td><td>${consumptionClassificationBadge(r)}</td><td><strong>${formatQty(r.vals[3].quantity)} ${eh(r.unit)}</strong></td><td>${formatQty(r.vals[2].quantity)}</td><td>${formatQty(r.vals[1].quantity)}</td><td>${formatQty(r.vals[0].quantity)}</td><td>${eh(formatCurrency(r.current.amount))}</td><td>${r.price>0?eh(formatCurrency(r.price)):'—'}</td><td>${consumptionVariationBadge(r.priceVariation)}</td><td><button type="button" class="btn btn-sm btn-outline-primary" data-consumption-product-history="${ea(r.materialKey)}" data-consumption-product-name="${ea(r.name)}" data-consumption-product-service="${ea(S.consumptionServiceHistoryId)}">Detalle</button></td></tr>`).join('')||'<tr><td colspan="10" class="text-center text-secondary py-4">Sin insumos para comparar.</td></tr>';
  }

  function previousMonthKey(value){const[y,m]=String(value).split('-').map(Number);return monthInputValue(new Date(y,m-2,15));}

  function exportConsumptionCsv() {
    const rows=filteredConsumptionRows();if(!rows.length){toast('No hay datos de consumo para exportar.','error');return;}
    const range=getConsumptionMode()==='range';const period=range?consumptionPeriodLabel():(E.consumptionMonth.value||monthInputValue(new Date()));
    const headers=range?['Período','Servicio','Producto','SKU','Unidad','Cantidad período','Valor período','Pedidos','Meses con consumo']:['Mes','Servicio','Producto','SKU','Unidad','Cantidad mes','Valor mes','Pedidos mes','Cantidad mes anterior','Promedio 3 meses','Variación vs promedio','Cantidad histórica','Valor histórico','Pedidos históricos','Señal'];
    let dataRows;
    if(range){const keys=consumptionRangeMonthKeys();const maps=rangeMonthlyMap();dataRows=rows.map((row)=>{const stats=rangeStats(maps.get(`${row.service_id}|${row.material_key}`),keys,'quantity');return[period,row.service_name,row.item_name,row.item_sku||'',row.unit||'unidad',csvNumber(row.range_quantity),csvNumber(row.range_amount),csvNumber(row.range_orders),stats.activeMonths];});}
    else{dataRows=rows.map((row)=>{const signal=consumptionSignal(row.month_quantity,row.avg_previous_3_quantity,row.previous_3_months_with_activity);const variation=consumptionVariation(row.month_quantity,row.avg_previous_3_quantity,row.previous_3_months_with_activity);return[period,row.service_name,row.item_name,row.item_sku||'',row.unit||'unidad',csvNumber(row.month_quantity),csvNumber(row.month_amount),csvNumber(row.month_orders),csvNumber(row.previous_month_quantity),csvNumber(row.avg_previous_3_quantity),variation==null?'':csvNumber(Math.round(variation*100)/100),csvNumber(row.historical_quantity),csvNumber(row.historical_amount),csvNumber(row.historical_orders),({high:'Alto',low:'Bajo',normal:'Habitual',new:'Nuevo',none:'Sin datos'})[signal]];});}
    const lines=[headers,...dataRows].map((row)=>row.map(csvCell).join(';')).join('\r\n');const blob=new Blob([`\ufeff${lines}`],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`consumo-clean-it-${range?'rango':period}.csv`;document.body.appendChild(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(url);
  }

  function csvNumber(value) {
    return number(value).toLocaleString('es-AR', { useGrouping: false, maximumFractionDigits: 2 });
  }

  function csvCell(value) {
    const text = String(value ?? '').replace(/"/g, '""');
    return `"${text}"`;
  }

  function consumptionErrorMessage(error) {
    const message = String(error?.message || '');
    if (message.includes('admin_consumption_') || message.includes('schema cache') || String(error?.code || '').includes('PGRST202')) {
      return 'El módulo de consumos no está completamente instalado en Supabase. Ejecutá el SQL de consumos indicado en LEEME.md y volvé a actualizar.';
    }
    return message || 'No se pudo calcular el consumo por servicio.';
  }

  function monthInputValue(date) {
    const value = new Date(date);
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
  }

  function monthLabel(value) {
    if (!/^\d{4}-\d{2}$/.test(String(value || ''))) return 'el mes seleccionado';
    const [year, month] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 15));
  }

  function monthLabelFromDate(value) {
    const text = String(value || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(text)) return '—';
    const [year, month] = text.split('-').map(Number);
    return new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(new Date(year, month - 1, 15));
  }

  function renderHistory() {
    const typeFilter = E.historyTypeFilter?.value || 'all';
    const query = normalize(E.historySearch?.value || '');

    const orderEvents = S.history.map((entry) => {
      const order = S.orders.find((item) => item.id === entry.order_id);
      const service = order ? serviceById(order.service_id) : null;
      const profile = S.profiles.find((item) => item.id === entry.changed_by);
      const isEdit = Boolean(entry.old_status && entry.old_status === entry.new_status);
      const changeHtml = isEdit
        ? '<div class="history-change"><span class="badge text-bg-primary"><i class="bi bi-pencil-square me-1"></i>Pedido editado</span></div>'
        : `<div class="history-change"><span class="status-badge ${ea(entry.old_status || 'pendiente')}">${eh(entry.old_status ? STATUS_LABELS[entry.old_status] : 'Creado')}</span><i class="bi bi-arrow-right history-arrow"></i><span class="status-badge ${ea(entry.new_status)}">${eh(STATUS_LABELS[entry.new_status] || entry.new_status)}</span></div>`;
      const userName = profile?.full_name || profile?.email || 'Sistema';
      const reference = order?.order_code || 'Pedido eliminado';
      const context = service?.name || '—';
      const detail = entry.notes || (isEdit ? 'Contenido del pedido modificado' : 'Cambio de estado del pedido');
      return {
        type: 'order',
        timestamp: entry.changed_at,
        searchText: normalize(`${reference} ${context} ${userName} ${detail} pedido ${entry.old_status || ''} ${entry.new_status || ''}`),
        html: `<tr>
          <td class="history-date">${dtf.format(new Date(entry.changed_at))}</td>
          <td><span class="history-type is-order"><i class="bi bi-bag-check"></i>Pedido</span></td>
          <td><button class="btn btn-link p-0 fw-bold text-decoration-none" type="button" data-order-open="${ea(entry.order_id)}">${eh(reference)}</button></td>
          <td>${eh(context)}</td>
          <td>${changeHtml}</td>
          <td>${eh(userName)}</td>
          <td>${eh(detail)}</td>
        </tr>`
      };
    });

    const priceEvents = (isFullAdmin() ? S.priceHistory : []).map((entry) => {
      const material = S.materials.find((item) => item.id === entry.material_id);
      const profile = S.profiles.find((item) => item.id === entry.changed_by);
      const materialName = entry.material_name_snapshot || material?.name || 'Insumo eliminado';
      const sku = entry.sku_snapshot || material?.sku || '';
      const oldPrice = number(entry.old_price);
      const newPrice = number(entry.new_price);
      const difference = roundMoney(newPrice - oldPrice);
      const percent = oldPrice > 0 ? (difference / oldPrice) * 100 : null;
      const direction = difference > 0 ? 'increase' : (difference < 0 ? 'decrease' : 'same');
      const directionLabel = difference > 0 ? 'Aumento' : (difference < 0 ? 'Disminución' : 'Sin variación');
      const userName = profile?.full_name || profile?.email || 'Sistema';
      const sourceParts = [];
      if (entry.source_file) sourceParts.push(`Archivo: ${entry.source_file}`);
      if (entry.source_sheet) sourceParts.push(`Hoja: ${entry.source_sheet}`);
      const method = entry.change_method === 'excel' || entry.source_file ? 'Importación Excel' : 'Edición manual';
      const detailParts = [method, ...sourceParts];
      if (difference !== 0) {
        detailParts.push(`${directionLabel}: ${difference > 0 ? '+' : ''}${formatCurrency(difference)}${percent == null ? '' : ` (${percent > 0 ? '+' : ''}${formatPercent(percent)})`}`);
      }
      const detail = detailParts.join(' · ');
      const priceChange = `<div class="history-price-change is-${direction}">
        <span>${eh(formatCurrency(oldPrice))}</span>
        <i class="bi bi-arrow-right history-arrow"></i>
        <strong>${eh(formatCurrency(newPrice))}</strong>
        ${difference === 0 ? '' : `<small>${difference > 0 ? '+' : ''}${eh(formatCurrency(difference))}${percent == null ? '' : ` · ${percent > 0 ? '+' : ''}${eh(formatPercent(percent))}`}</small>`}
      </div>`;
      return {
        type: 'price',
        timestamp: entry.changed_at,
        searchText: normalize(`${materialName} ${sku} ${userName} ${detail} precio`),
        html: `<tr class="history-price-row">
          <td class="history-date">${dtf.format(new Date(entry.changed_at))}</td>
          <td><span class="history-type is-price"><i class="bi bi-currency-dollar"></i>Precio</span></td>
          <td><div class="history-reference"><strong>${eh(materialName)}</strong>${sku ? `<small>SKU ${eh(sku)}</small>` : ''}</div></td>
          <td>Catálogo de insumos</td>
          <td>${priceChange}</td>
          <td>${eh(userName)}</td>
          <td>${eh(detail)}</td>
        </tr>`
      };
    });

    const visible = [...orderEvents, ...priceEvents]
      .filter((event) => typeFilter === 'all' || event.type === typeFilter)
      .filter((event) => !query || event.searchText.includes(query))
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    E.historyTableBody.innerHTML = visible.map((event) => event.html).join('')
      || '<tr><td colspan="7"><div class="empty-inline">No hay movimientos que coincidan con los filtros.</div></td></tr>';
    E.historyResultsCaption.textContent = `${visible.length} ${visible.length === 1 ? 'movimiento visible' : 'movimientos visibles'} · ${orderEvents.length} de pedidos${isFullAdmin() ? ` · ${priceEvents.length} de precios` : ''}`;
  }

  function renderServiceBudgetPreview() {
    const billing = clampMoney(E.serviceBilling?.value);
    const percent = Math.min(7, Math.max(5, number(E.serviceBudgetPercent?.value) || 5));
    E.serviceFiveValue.textContent = formatCurrency(billing * 0.05);
    E.serviceLimitValue.textContent = `${formatCurrency(billing * percent / 100)} (${formatPercent(percent)})`;
    E.serviceSevenValue.textContent = formatCurrency(billing * 0.07);
  }

  function cartMetrics() {
    const service = currentService();
    let totalUnits = 0;
    let totalAmount = 0;
    let selectedMaterials = 0;
    let unpricedCount = 0;

    S.draft.forEach((quantity, materialId) => {
      const qty = number(quantity);
      if (qty <= 0) return;
      const material = S.materials.find((item) => item.id === materialId);
      const price = number(material?.unit_price);
      selectedMaterials += 1;
      totalUnits += qty;
      totalAmount += qty * price;
      if (price <= 0) unpricedCount += 1;
    });

    S.extras.forEach((item) => {
      const qty = number(item.quantity);
      const price = number(item.unitPrice);
      totalUnits += qty;
      totalAmount += qty * price;
      if (price <= 0) unpricedCount += 1;
    });

    totalAmount = Math.round(totalAmount * 100) / 100;
    const billing = number(service?.monthly_billing);
    const limitPercent = Math.min(7, Math.max(5, number(service?.budget_limit_percent) || 5));
    const fiveAmount = Math.round(billing * 5) / 100;
    const sevenAmount = Math.round(billing * 7) / 100;
    const limitAmount = Math.round(billing * limitPercent) / 100;
    const status = billing <= 0 ? 'sin_configurar' : (totalAmount > sevenAmount ? 'sobre_7' : (totalAmount > limitAmount ? 'sobre_limite' : 'dentro'));
    const usagePercent = limitAmount > 0 ? totalAmount / limitAmount * 100 : 0;

    return {
      totalItems: selectedMaterials + S.extras.length,
      totalUnits,
      totalAmount,
      unpricedCount,
      billing,
      limitPercent,
      fiveAmount,
      sevenAmount,
      limitAmount,
      status,
      usagePercent
    };
  }

  function budgetStatusText(status) {
    return ({
      sin_configurar: 'Sin facturación configurada',
      dentro: 'Dentro del límite',
      sobre_limite: 'Supera el límite operativo',
      sobre_7: 'Supera el 7%'
    })[status] || 'Sin información';
  }


  function isOpenOperationalOrder(order) {
    return Boolean(order) && !['entregado','cancelado'].includes(order.status);
  }

  function orderBillingReferenceState(order) {
    const service=serviceById(order?.service_id);
    const snapshotBilling=roundMoney(number(order?.monthly_billing_snapshot));
    const snapshotPercent=number(order?.budget_limit_percent_snapshot) || 5;
    const currentBilling=roundMoney(number(service?.monthly_billing));
    const currentPercent=Math.min(7,Math.max(5,number(service?.budget_limit_percent)||5));
    const billingChanged=Math.abs(currentBilling-snapshotBilling)>=0.01;
    const percentChanged=Math.abs(currentPercent-snapshotPercent)>=0.001;
    const changed=Boolean(service) && (billingChanged || percentChanged);
    const reviewedBilling=order?.billing_reference_reviewed_service_billing == null ? null : roundMoney(order.billing_reference_reviewed_service_billing);
    const reviewedPercent=order?.billing_reference_reviewed_limit_percent == null ? null : number(order.billing_reference_reviewed_limit_percent);
    const reviewedCurrent=reviewedBilling!=null && reviewedPercent!=null &&
      Math.abs(reviewedBilling-currentBilling)<0.01 && Math.abs(reviewedPercent-currentPercent)<0.001;
    const decision=String(order?.billing_reference_decision||'');
    const open=isOpenOperationalOrder(order);
    const usingPrevious=open && changed && reviewedCurrent && decision==='previous';
    const needsReview=open && changed && !usingPrevious;
    const currentLimit=roundMoney(currentBilling*currentPercent/100);
    const currentFive=roundMoney(currentBilling*0.05);
    const currentSeven=roundMoney(currentBilling*0.07);
    const snapshotLimit=roundMoney(number(order?.budget_limit_amount_snapshot) || snapshotBilling*snapshotPercent/100);
    const snapshotFive=roundMoney(number(order?.budget_five_percent_snapshot) || snapshotBilling*0.05);
    const snapshotSeven=roundMoney(number(order?.budget_seven_percent_snapshot) || snapshotBilling*0.07);
    return {
      service,open,changed,billingChanged,percentChanged,needsReview,usingPrevious,decision,
      snapshotBilling,snapshotPercent,snapshotLimit,snapshotFive,snapshotSeven,
      currentBilling,currentPercent,currentLimit,currentFive,currentSeven,
      billingDifference:roundMoney(currentBilling-snapshotBilling)
    };
  }

  function ordersNeedingBillingReferenceReview() {
    return S.orders.filter((order)=>orderBillingReferenceState(order).needsReview);
  }

  function renderOrdersBillingChangeAlert() {
    if (!E.ordersBillingChangeAlert) return;
    const rows=ordersNeedingBillingReferenceReview();
    const visible=isFullAdmin() && rows.length>0;
    E.ordersBillingChangeAlert.classList.toggle('d-none',!visible);
    if (!visible) return;
    E.ordersBillingChangeAlertTitle.textContent=`${rows.length} pedido${rows.length===1?'':'s'} abierto${rows.length===1?' usa':'s usan'} una facturación anterior`;
    E.ordersBillingChangeAlertText.textContent='La facturación o el porcentaje operativo del servicio cambió después de crear esos pedidos. La barra sigue usando la referencia anterior hasta que Operaciones elija qué criterio conservar.';
    E.applyCurrentBillingToOpenOrdersButton.innerHTML=`<i class="bi bi-arrow-repeat me-2"></i>Usar nueva facturación en todos (${rows.length})`;
  }

  function orderBillingReferenceBadge(order) {
    const state=orderBillingReferenceState(order);
    if (state.needsReview) return '<div class="billing-reference-badge is-review"><i class="bi bi-exclamation-triangle-fill"></i>Facturación cambió · revisar</div>';
    if (state.usingPrevious) return '<div class="billing-reference-badge is-previous"><i class="bi bi-clock-history"></i>Usa límite anterior</div>';
    return '';
  }

  function renderOrderBillingReferenceAlert(order) {
    if (!E.orderBillingReferenceAlert) return;
    const state=orderBillingReferenceState(order);
    if (!state.needsReview && !state.usingPrevious) {
      E.orderBillingReferenceAlert.innerHTML='';
      E.orderBillingReferenceAlert.classList.add('d-none');
      return;
    }
    const direction=state.billingDifference>0?'aumentó':state.billingDifference<0?'disminuyó':'cambió';
    const oldValues=`<div class="billing-reference-option-card is-old"><span>Referencia del pedido</span><strong>${eh(formatCurrency(state.snapshotBilling))}</strong><small>5%: ${eh(formatCurrency(state.snapshotFive))} · Límite ${eh(formatPercent(state.snapshotPercent))}: ${eh(formatCurrency(state.snapshotLimit))} · 7%: ${eh(formatCurrency(state.snapshotSeven))}</small></div>`;
    const newValues=`<div class="billing-reference-option-card is-new"><span>Facturación actual del servicio</span><strong>${eh(formatCurrency(state.currentBilling))}</strong><small>5%: ${eh(formatCurrency(state.currentFive))} · Límite ${eh(formatPercent(state.currentPercent))}: ${eh(formatCurrency(state.currentLimit))} · 7%: ${eh(formatCurrency(state.currentSeven))}</small></div>`;
    if (state.needsReview) {
      E.orderBillingReferenceAlert.className='billing-reference-order-alert is-review mb-3';
      E.orderBillingReferenceAlert.innerHTML=`
        <div class="billing-reference-order-head"><div><span class="eyebrow">Referencia presupuestaria pendiente</span><h6>La facturación del servicio ${eh(direction)} desde que se creó este pedido</h6><p>Elegí qué referencia debe usar la barra y el control del pedido. La opción recomendada es trabajar con la facturación actual.</p></div><i class="bi bi-exclamation-triangle-fill"></i></div>
        <div class="billing-reference-options">${oldValues}${newValues}</div>
        <div class="billing-reference-actions">
          <button class="btn btn-primary fw-bold" type="button" data-order-billing-reference="current" data-order-billing-id="${ea(order.id)}"><i class="bi bi-arrow-repeat me-2"></i>Usar nueva facturación</button>
          <button class="btn btn-outline-secondary fw-bold" type="button" data-order-billing-reference="previous" data-order-billing-id="${ea(order.id)}"><i class="bi bi-clock-history me-2"></i>Mantener facturación anterior</button>
        </div>`;
    } else {
      E.orderBillingReferenceAlert.className='billing-reference-order-alert is-previous mb-3';
      E.orderBillingReferenceAlert.innerHTML=`
        <div class="billing-reference-order-head"><div><span class="eyebrow">Referencia elegida</span><h6>Este pedido continúa trabajando con la facturación anterior</h6><p>La decisión ya fue registrada. La barra permanece sobre la referencia original, aunque el servicio tenga una facturación más nueva.</p></div><i class="bi bi-clock-history"></i></div>
        <div class="billing-reference-options">${oldValues}${newValues}</div>
        <div class="billing-reference-actions"><button class="btn btn-primary fw-bold" type="button" data-order-billing-reference="current" data-order-billing-id="${ea(order.id)}"><i class="bi bi-arrow-repeat me-2"></i>Pasar a nueva facturación</button></div>`;
    }
    E.orderBillingReferenceAlert.classList.remove('d-none');
  }

  async function setOrderBillingReference(orderId,mode,button=null) {
    if (!isFullAdmin()) { toast('Solo el administrador puede definir la referencia presupuestaria.', 'error'); return; }
    if (!['current','previous'].includes(mode)) return;
    const order=S.orders.find((item)=>item.id===orderId);
    if (!order) return;
    const state=orderBillingReferenceState(order);
    const actionText=mode==='current'
      ? `usar la facturación actual de ${formatCurrency(state.currentBilling)}`
      : `mantener la facturación anterior de ${formatCurrency(state.snapshotBilling)}`;
    if (!confirm(`Este pedido pasará a ${actionText}. ¿Continuar?`)) return;
    if (button) buttonBusy(button,true,mode==='current'?'Actualizando referencia...':'Guardando decisión...');
    try {
      const { error }=await S.sb.rpc('admin_set_order_billing_reference',{p_order_id:orderId,p_mode:mode});
      if (error) {
        if (/admin_set_order_billing_reference|schema cache|function/i.test(String(error.message||''))) {
          throw new Error('Falta instalar la actualización de base de datos. Ejecutá actualizar-referencia-facturacion-pedidos.sql en Supabase.');
        }
        throw error;
      }
      await refreshAdmin(false);
      const updated=S.orders.find((item)=>item.id===orderId);
      if (updated && S.selectedOrderId===orderId) renderOrderDetail(updated);
      toast(mode==='current'?'El pedido ahora usa la facturación actual del servicio.':'Se registró que este pedido seguirá usando la facturación anterior.','success');
    } catch(error) {
      console.error(error);
      toast(error.message||'No se pudo actualizar la referencia del pedido.','error');
    } finally {
      if (button && document.body.contains(button)) buttonBusy(button,false);
    }
  }

  async function applyCurrentBillingToAllOpenOrders() {
    if (!isFullAdmin()) return;
    const rows=ordersNeedingBillingReferenceReview();
    if (!rows.length) { toast('No hay pedidos abiertos pendientes de revisar.', 'success'); return; }
    if (!confirm(`Se actualizarán ${rows.length} pedido${rows.length===1?'':'s'} abierto${rows.length===1?'':'s'} para que usen la facturación y el límite actuales de sus servicios. Los pedidos entregados o cancelados no se modifican. ¿Continuar?`)) return;
    buttonBusy(E.applyCurrentBillingToOpenOrdersButton,true,'Actualizando pedidos...');
    let updated=0;
    const failures=[];
    try {
      for (const order of rows) {
        const { error }=await S.sb.rpc('admin_set_order_billing_reference',{p_order_id:order.id,p_mode:'current'});
        if (error) failures.push(`${order.order_code}: ${error.message}`); else updated+=1;
      }
      await refreshAdmin(false);
      if (failures.length) toast(`${updated} pedidos actualizados. ${failures.length} no pudieron modificarse.`, 'error');
      else toast(`${updated} pedido${updated===1?'':'s'} actualizado${updated===1?'':'s'} a la nueva facturación.`, 'success');
    } catch(error) {
      console.error(error);
      toast(error.message||'No se pudieron actualizar los pedidos.','error');
    } finally {
      buttonBusy(E.applyCurrentBillingToOpenOrdersButton,false);
      renderOrders();
    }
  }

  function orderBudgetMetrics(order) {
    const totalAmount = roundMoney(number(order?.total_amount));
    const billing = number(order?.monthly_billing_snapshot);
    const snapshotLimitAmount = roundMoney(number(order?.budget_limit_amount_snapshot));
    const snapshotLimitPercent = number(order?.budget_limit_percent_snapshot);
    const limitPercent = snapshotLimitPercent > 0
      ? Math.min(7, Math.max(0, snapshotLimitPercent))
      : (billing > 0 && snapshotLimitAmount > 0 ? Math.min(7, snapshotLimitAmount / billing * 100) : 0);
    const limitAmount = snapshotLimitAmount > 0
      ? snapshotLimitAmount
      : roundMoney(billing * limitPercent / 100);
    const sevenAmount = number(order?.budget_seven_percent_snapshot) > 0
      ? roundMoney(order.budget_seven_percent_snapshot)
      : roundMoney(billing * 0.07);
    const status = billing <= 0 || sevenAmount <= 0
      ? 'sin_configurar'
      : (totalAmount > sevenAmount ? 'sobre_7' : (totalAmount > limitAmount ? 'sobre_limite' : 'dentro'));
    const usagePercent = sevenAmount > 0 ? totalAmount / sevenAmount * 100 : 0;
    const differenceToSeven = roundMoney(sevenAmount - totalAmount);
    const differenceToLimit = roundMoney(limitAmount - totalAmount);
    const limitMarkerPercent = sevenAmount > 0 ? Math.max(0, Math.min(100, limitAmount / sevenAmount * 100)) : 0;
    return { totalAmount, billing, limitPercent, limitAmount, sevenAmount, status, usagePercent, differenceToSeven, differenceToLimit, limitMarkerPercent };
  }

  function budgetVisualClass(status) {
    return status === 'sobre_7' ? 'danger' : (status === 'sobre_limite' ? 'warning' : (status === 'dentro' ? 'success' : 'muted'));
  }

  function budgetLimitMarker(order) {
    const metrics = orderBudgetMetrics(order);
    if (metrics.status === 'sin_configurar') return '';
    return `<i class="budget-limit-marker" style="left:${metrics.limitMarkerPercent.toFixed(2)}%" aria-hidden="true"></i>`;
  }

  function orderBudgetMiniProgress(order) {
    const metrics = orderBudgetMetrics(order);
    if (metrics.status === 'sin_configurar') {
      return `<div class="order-budget-mini is-muted"><div class="order-budget-mini-head"><span>Sin referencia presupuestaria</span></div><div class="order-budget-track"><span style="width:0%"></span></div></div>`;
    }
    const visual = budgetVisualClass(metrics.status);
    const progress = Math.max(0, Math.min(100, metrics.usagePercent));
    return `<div class="order-budget-mini is-${visual}" title="${ea(`Uso del 7%: ${formatPercent(metrics.usagePercent)} · Límite operativo: ${formatPercent(metrics.limitPercent)}`)}">
      <div class="order-budget-mini-head"><span>Uso del máximo 7%</span><strong>${eh(formatPercent(metrics.usagePercent))}</strong></div>
      <div class="order-budget-track" role="progressbar" aria-label="Uso de la referencia máxima del 7%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.max(0, Math.min(100, metrics.usagePercent)))}"><span style="width:${progress.toFixed(2)}%"></span>${budgetLimitMarker(order)}</div>
    </div>`;
  }

  function orderBudgetOverview(order) {
    const metrics = orderBudgetMetrics(order);
    const visual = budgetVisualClass(metrics.status);
    if (metrics.status === 'sin_configurar') {
      return `<section class="order-budget-overview is-muted" aria-label="Control presupuestario">
        <div class="order-budget-overview-head"><div><div class="order-meta-label">Control presupuestario</div><div class="order-budget-overview-total">${eh(formatCurrency(metrics.totalAmount))}</div></div><span class="order-budget-overview-pill">Sin configurar</span></div>
        <div class="order-budget-empty"><i class="bi bi-info-circle"></i><span>Este servicio no tiene facturación mensual configurada, por lo que no puede calcularse la barra de referencia.</span></div>
      </section>`;
    }
    const progress = Math.max(0, Math.min(100, metrics.usagePercent));
    const resultText = metrics.status === 'sobre_7'
      ? `Exceso sobre el 7%: ${formatCurrency(Math.abs(metrics.differenceToSeven))}`
      : (metrics.status === 'sobre_limite'
        ? `Supera el límite operativo por ${formatCurrency(Math.abs(metrics.differenceToLimit))}`
        : `Margen hasta el límite: ${formatCurrency(Math.max(0, metrics.differenceToLimit))}`);
    return `<section class="order-budget-overview is-${visual}" aria-label="Control presupuestario">
      <div class="order-budget-overview-head">
        <div><div class="order-meta-label">Total actual del pedido</div><div class="order-budget-overview-total">${eh(formatCurrency(metrics.totalAmount))}</div></div>
        <span class="order-budget-overview-pill">${eh(budgetStatusText(metrics.status))}</span>
      </div>
      <div class="order-budget-overview-grid">
        <div><span>Límite operativo</span><strong>${eh(formatCurrency(metrics.limitAmount))} (${eh(formatPercent(metrics.limitPercent))})</strong></div>
        <div><span>Referencia máxima</span><strong>${eh(formatCurrency(metrics.sevenAmount))} (7%)</strong></div>
        <div><span>Uso del máximo</span><strong>${eh(formatPercent(metrics.usagePercent))}</strong></div>
        <div><span>Resultado</span><strong>${eh(resultText)}</strong></div>
      </div>
      <div class="order-budget-overview-track" role="progressbar" aria-label="Uso de la referencia máxima del 7%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(Math.max(0, Math.min(100, metrics.usagePercent)))}"><span style="width:${progress.toFixed(2)}%"></span>${budgetLimitMarker(order)}</div>
      <div class="order-budget-overview-caption">La marca vertical indica el límite operativo configurado. La barra completa representa el 7% de la facturación mensual.</div>
    </section>`;
  }

  function budgetBadge(order) {
    const status = orderBudgetMetrics(order).status;
    const klass = status === 'sobre_7' ? 'budget-badge-danger' : (status === 'sobre_limite' ? 'budget-badge-warning' : (status === 'dentro' ? 'budget-badge-ok' : 'budget-badge-muted'));
    return `<div class="budget-badge ${klass}">${eh(budgetStatusText(status))}</div>`;
  }

  function currentService() {
    return S.services.find((item) => item.id === S.publicServiceId) || null;
  }

  function isMaterialHiddenForService(materialId, serviceId) {
    if (!serviceId) return false;
    return S.serviceMaterialExclusions.some((item) => item.service_id === serviceId && item.material_id === materialId);
  }

  function visibleMaterialsForService(serviceId) {
    return S.materials.filter((material) => material.active !== false && !isMaterialHiddenForService(material.id, serviceId));
  }

  function serviceById(id) {
    return S.services.find((item) => item.id === id) || null;
  }

  function itemsForOrder(orderId) {
    return S.orderItems.filter((item) => item.order_id === orderId).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  }

  function getSelectedOrder() {
    return S.orders.find((item) => item.id === S.selectedOrderId) || null;
  }

  function materialSort(a, b) {
    return String(a.category || '').localeCompare(String(b.category || ''), 'es') ||
      number(a.sort_order) - number(b.sort_order) ||
      String(a.name || '').localeCompare(String(b.name || ''), 'es');
  }

  function orderPriorityScore(order) {
    let score = 0;
    if (!['entregado', 'cancelado'].includes(order.status)) score += 100;
    if (order.priority === 'urgente') score += 50;
    if (order.status === 'pendiente') score += 20;
    return score;
  }

  function showLoading() {
    E.loadingScreen.classList.remove('d-none');
  }

  function toggleAccessPassword() {
    const show = E.accessLoginPassword.type === 'password';
    E.accessLoginPassword.type = show ? 'text' : 'password';
    E.accessTogglePassword.innerHTML = `<i class="bi ${show ? 'bi-eye-slash' : 'bi-eye'}"></i>`;
    E.accessTogglePassword.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  }

  function togglePassword() {
    const show = E.loginPassword.type === 'password';
    E.loginPassword.type = show ? 'text' : 'password';
    E.togglePassword.innerHTML = `<i class="bi ${show ? 'bi-eye-slash' : 'bi-eye'}"></i>`;
  }

  function showEntryError(message) {
    E.publicEntryError.textContent = message;
    E.publicEntryError.classList.remove('d-none');
  }

  function hideEntryError() {
    E.publicEntryError.classList.add('d-none');
    E.publicEntryError.textContent = '';
  }

  function showAccessLoginError(message) {
    E.accessLoginError.textContent = message;
    E.accessLoginError.classList.remove('d-none');
  }

  function hideAccessLoginError() {
    E.accessLoginError.classList.add('d-none');
    E.accessLoginError.textContent = '';
  }

  function showAccessLoginSuccess(message) {
    E.accessLoginSuccess.textContent = message;
    E.accessLoginSuccess.classList.remove('d-none');
  }

  function hideAccessLoginSuccess() {
    E.accessLoginSuccess.classList.add('d-none');
    E.accessLoginSuccess.textContent = '';
  }

  function showLoginError(message) {
    E.loginError.textContent = message;
    E.loginError.classList.remove('d-none');
  }

  function hideLoginError() {
    E.loginError.classList.add('d-none');
    E.loginError.textContent = '';
  }

  function toast(message, type = 'info') {
    E.toastBody.textContent = message;
    E.appToast.classList.remove('toast-success', 'toast-error', 'toast-info');
    E.appToast.classList.add(`toast-${type}`);
    M.toast.show();
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copiado al portapapeles.', 'success');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      toast('Copiado al portapapeles.', 'success');
    }
  }

  function buttonBusy(button, busy, label = '') {
    if (!button) return;
    if (busy) {
      if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      if (label) button.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>${eh(label)}`;
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }


  function setupSmartHorizontalScrollbars() {
    // Cada tabla ancha recibe una segunda barra horizontal en su parte superior.
    // Esa barra queda "sticky" debajo del encabezado mientras el usuario recorre
    // verticalmente la tabla. Es más fiable que una barra flotante global y evita
    // tener que llegar al último renglón para desplazarse hacia los costados.
    const selector = '.table-responsive, [data-ci-hscroll]';
    const enhanced = new WeakSet();
    const cleaners = [];

    const topbarHeight = () => {
      const topbar = document.querySelector('.topbar');
      if (!topbar || getComputedStyle(topbar).display === 'none') return 0;
      return Math.max(0, Math.round(topbar.getBoundingClientRect().height));
    };

    const enhance = (target) => {
      if (!(target instanceof HTMLElement) || enhanced.has(target)) return;
      enhanced.add(target);
      target.classList.add('ci-hscroll-target');

      const host = target.parentElement;
      if (!host) return;
      host.classList.add('ci-hscroll-host');

      const dock = document.createElement('div');
      dock.className = 'ci-hscroll-dock';
      dock.setAttribute('role', 'scrollbar');
      dock.setAttribute('aria-label', 'Mover tabla horizontalmente');
      dock.innerHTML = '<div class="ci-hscroll-dock-spacer"></div>';
      host.insertBefore(dock, target);
      const spacer = dock.firstElementChild;

      let syncing = false;
      let raf = 0;

      const update = () => {
        raf = 0;
        if (!target.isConnected || !dock.isConnected) return;

        const content = target.querySelector('table') || target.firstElementChild;
        const contentWidth = Math.max(
          target.scrollWidth || 0,
          content instanceof HTMLElement ? content.scrollWidth : 0,
          content instanceof HTMLElement ? Math.ceil(content.getBoundingClientRect().width) : 0
        );
        const viewportWidth = target.clientWidth || Math.ceil(target.getBoundingClientRect().width);
        const needsScroll = contentWidth > viewportWidth + 2;

        dock.classList.toggle('d-none', !needsScroll);
        if (!needsScroll) return;

        // En la vista principal se pega debajo de la barra superior. Dentro de un
        // modal se pega al borde superior del área desplazable del modal.
        const inModal = Boolean(target.closest('.modal'));
        dock.style.setProperty('--ci-hscroll-top', `${inModal ? 0 : topbarHeight()}px`);
        spacer.style.width = `${Math.max(contentWidth, viewportWidth + 1)}px`;

        // Mantener exactamente la misma posición lateral después de renderizados,
        // filtros, cambios de pestaña o actualización de datos.
        if (!syncing && Math.abs(dock.scrollLeft - target.scrollLeft) > 1) {
          syncing = true;
          dock.scrollLeft = target.scrollLeft;
          syncing = false;
        }
      };

      const schedule = () => {
        if (raf) return;
        raf = requestAnimationFrame(update);
      };

      const fromDock = () => {
        if (syncing) return;
        syncing = true;
        target.scrollLeft = dock.scrollLeft;
        syncing = false;
      };

      const fromTarget = () => {
        if (syncing) return;
        syncing = true;
        dock.scrollLeft = target.scrollLeft;
        syncing = false;
      };

      dock.addEventListener('scroll', fromDock, { passive: true });
      target.addEventListener('scroll', fromTarget, { passive: true });

      let resizeObserver = null;
      if ('ResizeObserver' in window) {
        resizeObserver = new ResizeObserver(schedule);
        resizeObserver.observe(target);
        const content = target.querySelector('table') || target.firstElementChild;
        if (content instanceof HTMLElement) resizeObserver.observe(content);
      }

      cleaners.push(() => resizeObserver?.disconnect());
      schedule();
      // Varias tablas se llenan luego de llamadas a Supabase; una segunda medición
      // evita que queden ocultas por haber estado vacías durante el primer render.
      setTimeout(schedule, 0);
      setTimeout(schedule, 250);
    };

    const scan = () => {
      document.querySelectorAll(selector).forEach(enhance);
      document.querySelectorAll('.ci-hscroll-target').forEach((target) => {
        if (target instanceof HTMLElement) {
          // Forzamos un resize sintético para recalcular tablas cuyo contenido cambió.
          target.dispatchEvent(new Event('ci-hscroll-refresh'));
        }
      });
    };

    // Cada target escucha también este evento liviano, usado por el observer global.
    document.addEventListener('ci-hscroll-refresh-all', () => {
      document.querySelectorAll('.ci-hscroll-target').forEach((target) => {
        const dock = target.previousElementSibling;
        if (dock?.classList.contains('ci-hscroll-dock')) {
          const content = target.querySelector('table') || target.firstElementChild;
          const width = Math.max(target.scrollWidth || 0, content instanceof HTMLElement ? content.scrollWidth : 0);
          const client = target.clientWidth || 0;
          dock.classList.toggle('d-none', !(width > client + 2));
          const spacer = dock.firstElementChild;
          if (spacer instanceof HTMLElement) spacer.style.width = `${Math.max(width, client + 1)}px`;
          if (!dock.classList.contains('d-none')) dock.scrollLeft = target.scrollLeft;
        }
      });
    });

    const observer = new MutationObserver(() => {
      scan();
      document.dispatchEvent(new Event('ci-hscroll-refresh-all'));
    });
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('resize', () => document.dispatchEvent(new Event('ci-hscroll-refresh-all')), { passive: true });
    document.addEventListener('shown.bs.modal', () => setTimeout(() => document.dispatchEvent(new Event('ci-hscroll-refresh-all')), 0));
    document.addEventListener('shown.bs.tab', () => setTimeout(() => document.dispatchEvent(new Event('ci-hscroll-refresh-all')), 0));
    document.addEventListener('click', () => setTimeout(() => document.dispatchEvent(new Event('ci-hscroll-refresh-all')), 0), true);

    scan();
  }

  function publicErrorMessage(error) {
    const message = String(error?.message || '');
    if (message.includes('supervisor_order_bootstrap') || message.includes('schema cache')) return 'La base de datos todavía no tiene instalada la última versión. Ejecutá actualizar-login-obligatorio.sql.';
    return message || 'No se pudieron cargar los servicios.';
  }

  function publicCreateErrorMessage(error) {
    const message = String(error?.message || '');
    if (message.includes('supervisor_create_order') || message.includes('schema cache')) return 'La función de pedidos no está actualizada. Ejecutá actualizar-operario-y-buscador-servicios.sql en Supabase.';
    return message || 'No se pudo registrar el pedido.';
  }

  function normalize(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function normalizeCuit(value) {
    return String(value ?? '').replace(/[^0-9]/g, '');
  }

  function isCuitFormatValid(value) {
    return /^\d{11}$/.test(normalizeCuit(value));
  }

  function formatCuit(value) {
    const digits=normalizeCuit(value);
    if (digits.length!==11) return digits || '';
    return `${digits.slice(0,2)}-${digits.slice(2,10)}-${digits.slice(10)}`;
  }

  function slugify(value) {
    const base = normalize(value).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `${base || 'insumo'}-${Date.now().toString(36)}`;
  }

  function number(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function clampQty(value, min = 0) {
    return Math.min(999, Math.max(min, Math.round(number(value) * 100) / 100));
  }

  function formatQty(value) {
    const qty = number(value);
    return Number.isInteger(qty) ? String(qty) : qty.toLocaleString('es-AR', { maximumFractionDigits: 2 });
  }

  function formatInputQty(value) {
    const qty = number(value);
    return Number.isInteger(qty) ? String(qty) : String(Math.round(qty * 100) / 100);
  }

  function vatAmount(subtotal, rate = DEFAULT_VAT_PERCENT) {
    return roundMoney(number(subtotal) * number(rate) / 100);
  }

  function totalWithVat(subtotal, rate = DEFAULT_VAT_PERCENT) {
    return roundMoney(number(subtotal) + vatAmount(subtotal, rate));
  }

  function roundMoney(value) {
    return Math.round((number(value) + Number.EPSILON) * 100) / 100;
  }

  function clampMoney(value) {
    return Math.min(999999999.99, Math.max(0, Math.round(number(value) * 100) / 100));
  }

  function formatMoneyInput(value) {
    return String(Math.round(number(value) * 100) / 100);
  }

  function formatCurrency(value) {
    return number(value).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
  }

  function formatPercent(value) {
    return `${number(value).toLocaleString('es-AR', { maximumFractionDigits: 2 })}%`;
  }

  function localDateKey(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function eh(value) {
    return String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  function ea(value) {
    return eh(value).replace(/`/g, '&#96;');
  }
})();
