// 实体名英文映射成中文
export const mapEntityNameEn2Zh = (text: string): string => {
  // 统一维护所有映射关系（单个实体 + 复合组合）
  const mapper: Record<string, string> = {
    // ========== 基础对象类型映射 ==========
    // 金融相关实体
    "Organ": "机构",
    "KpiDescription": "指标描述",
    "Person": "客户",
    "Product": "产品",
    "KpiOfDailyCompanyDepositByRMBAndForeign": "本外币公司存款日均余额",
    "KpiOfDailyCompanyDepositByRMB": "人民币公司存款日均余额",
    "KpiOfDailyCompanyDepositByForeign": "外币公司存款日均余额",
    "KpiOfDailyCompanyTimeDeposit": "公司定期存款日均余额",
    "KpiOfDailyCompanyDemandDeposit": "公司活期存款日均余额",
    "KpiOfCorporateWealthManagement": "法人理财",
    "KpiOfDailyPersonalLoanByRMBAndForeign": "本外币个人贷款日均余额",
    "KpiOfDailyPersonalHousingLoan": "个人住房贷款日均余额",
    "KpiOfDailyPersonalConsumptionLoan": "个人消费贷款日均余额",
    "KpiOfDailyPersonalBusinessLoan": "个人经营性贷款日均余额",
    "KpiOfOperatingIncome": "营业收入",
    "KpiOfNetFeeAndCommissionIncome": "手佣净收入",
    "KpiOfNetInterestIncome": "利息净收入", // 修正错别字：净争 → 净
    "KpiOfTotalDeposit": "各项存款",
    "KpiOfTotalLoan": "各项贷款",

    // 实验相关实体
    "Antibody": "抗体",
    "AntibodySample": "抗体样本",
    "CellSample": "细胞样本",
    "User": "用户",
    "NeutralizationData": "中和实验数据",
    "NeutralizationExperiment": "中和实验",
    "NeutralizationIc50Fit": "IC50拟合实验",
    "NeutralizationIc50FitData": "IC50拟合数据",
    "PseudovirusSample": "假病毒样本",
    "ExpManual": "实验手册",

    // ========== 关系类型映射 ==========
    "Own": "下辖",
    "AnalysisKpiIn": "下钻分析",
    "Hold": "持有",
    "RelatedTo": "相关联",
    "ConsumedBy": "被用于",
    "Produces": "产生",
    "Operates": "操作",
    "Defines": "定义",

    // ========== 复合组合映射（整体匹配优先） ==========
    "AntibodySample-ConsumedBy-NeutralizationExperiment": "抗体样本-被用于-中和实验",
    "CellSample-ConsumedBy-NeutralizationExperiment": "细胞样本-被用于-中和实验",
    "PseudovirusSample-ConsumedBy-NeutralizationExperiment": "假病毒样本-被用于-中和实验",
    "NeutralizationExperiment-Produces-NeutralizationData": "中和实验-产生-中和实验数据",
    "NeutralizationData-ConsumedBy-NeutralizationIc50Fit": "中和实验数据-被用于-IC50拟合实验",
    "NeutralizationIc50Fit-Produces-NeutralizationIc50FitData": "IC50拟合实验-产生-IC50拟合数据",
    "User-Operates-NeutralizationExperiment": "用户-操作-中和实验",
    "User-Operates-NeutralizationIc50Fit": "用户-操作-IC50拟合实验",
    "Antibody-Defines-AntibodySample": "抗体-定义-抗体样本",
    "ExpManual-Defines-NeutralizationExperiment": "实验手册-定义-中和实验",
    // 金融相关复合组合（补充原注释里的映射）
    "Organ-Own-Organ": "机构-下辖-机构",
    "Organ-AnalysisKpiIn-Person": "机构-下钻分析-客户",
    "Organ-AnalysisKpiIn-Product": "机构-下钻分析-产品",
    "Organ-Hold-KpiOfDailyCompanyDepositByRMBAndForeign": "机构-持有-本外币公司存款日均余额",
    "Organ-Hold-KpiOfDailyCompanyDepositByRMB": "机构-持有-人民币公司存款日均余额",
    "Organ-Hold-KpiOfDailyCompanyDepositByForeign": "机构-持有-外币公司存款日均余额",
    "KpiOfDailyCompanyDepositByRMBAndForeign-RelatedTo-KpiOfDailyCompanyDepositByRMB": "本外币公司存款日均余额-相关联-人民币公司存款日均余额",
    "KpiOfDailyCompanyDepositByRMBAndForeign-RelatedTo-KpiOfDailyCompanyDepositByForeign": "本外币公司存款日均余额-相关联-外币公司存款日均余额"
  };

  // 空值处理
  if (!text?.trim()) {
    return "";
  }

  // 第一步：优先匹配整体（复合组合）
  if (mapper[text]) {
    return mapper[text];
  }

  // 第二步：拆分后逐个映射（适用于未定义整体映射的带-组合）
  if (text.includes('-')) {
    const transformedParts = text.split('-').map(part => mapper[part] || part);
    return transformedParts.join('-');
  }

  // 第三步：无匹配则返回原文本
  return text;
};