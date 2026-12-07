import type { Locale } from '@/i18n-config'

export function getPurchasingContent(locale: Locale) {
  return locale === 'zh' ? {
    title: '跨境采购与询盘须知',
    intro: 'Cooyue Tech 位于中国杭州，面向海外项目提供红外设备选型、销售、定制及售后对接。本站是询盘目录，不是即时下单商城；目录展示不等于已确认库存、授权经销资格或目的地供货许可。',
    notice: '目前没有公开统一的服务国家清单、结算币种、付款方式或 MOQ。以下说明区分已知流程与报价前必须确认的条款，不把未确认事项当作承诺。收到完整书面报价前，请勿安排付款。',
    sections: [
      { title: '目的地与服务范围', text: '询盘请写明收货国家、城市、邮编、最终用途及使用方类型。海外项目需逐单核对型号、承运路线和目的地可供性；本页不代表所有国家或所有型号均可服务。转售、集成与最终使用请分别注明。' },
      { title: '报价币种与付款', text: '请提供期望报价币种、公司抬头和采购流程要求。可接受币种、付款渠道、收款主体、付款节点及银行费用须在正式报价中列明。网站不收取在线付款，也没有承诺支持信用卡、PayPal 或任何特定付款方式。' },
      { title: '样品、数量与 MOQ', text: '可以提交单台评估、样品或批量需求；提交样品询盘不等于承诺单台供货。请分别写明评估数量与预计批量，样品费用、最小订购量、现货状态及定制起订条件按型号书面确认。' },
      { title: '运费、税费与进口责任', text: '请告知是否有货代，以及希望由哪方负责运输和进口清关。报价应写明运输方式、保险、贸易术语与指定地点，以及运费、进口关税、税款和清关费用是否包含；不要把产品报价理解为含税到门价。未书面确认前，不假定 DDP 或任何其他交付条款。' },
      { title: '配置、兼容性与文件', text: '核对完整型号及版本、分辨率、帧率、镜头、接口、软件、手机兼容性、附件和电源。气体检测需要逐项确认目标气体、镜头及工况。请列明目的地所需证书或文件；系列资料、目录图片和第三方品牌展示均不是具体配置的符合性或授权证明。' },
      { title: '交付、保修与售后', text: '请给出期望到货日期、验收方式和保修要求。生产或备货周期、运输时间、保修主体与范围、故障处理、退换条件及跨境返修运费需要在订单前确认，不以通用目录内容代替订单条款。' },
    ],
    checklistTitle: '一次性提供这些信息，减少往返确认',
    checklist: '型号及版本：\n用途 / 目标与工况：\n评估数量 / 批量数量：\n目的地国家、城市、邮编：\n最终使用方类型：\n分辨率、镜头、接口与软件要求：\n所需附件、证书或文件：\n期望币种与付款流程：\n运输、清关及税费要求：\n期望到货日期：\n验收、保修与售后问题：',
    button: '用此清单开始询盘',
  } : {
    title: 'International Purchasing & RFQ Guide',
    intro: 'Cooyue Tech is based in Hangzhou, China and supports overseas infrared equipment selection, sales, customization and after-sales coordination. This is an inquiry catalog, not an instant-checkout store. A listing is not confirmation of stock, authorized-distributor status or supply eligibility for your destination.',
    notice: 'No universal country list, settlement currency, payment method or MOQ is currently published. This guide separates the inquiry process from terms that still need a written quotation. Do not arrange payment before receiving complete written terms.',
    sections: [
      { title: 'Destinations and service availability', text: 'Include the ship-to country, city, postal code, end use and end-user type. Model availability, shipping routes and destination eligibility must be checked per inquiry; this page does not promise worldwide supply of every model. Specify whether the purchase is for end use, integration or resale.' },
      { title: 'Currency and payment', text: 'State your preferred quotation currency, company billing details and procurement requirements. Accepted currency, payment channel, beneficiary, payment milestones and bank charges must appear in the written quotation. The website takes no online payment and does not promise acceptance of cards, PayPal or any particular payment method.' },
      { title: 'Samples, quantities and MOQ', text: 'You can request a single evaluation unit, samples or a volume quotation; a sample inquiry is not a commitment to single-unit supply. Separate evaluation quantity from expected production volume. Sample charges, minimum order quantity, stock and customization minimums are confirmed for the specific model.' },
      { title: 'Freight, duties and import responsibility', text: 'Tell us whether you have a freight forwarder and who should arrange transport and import clearance. The quotation should identify transport, insurance, the delivery term and named place, and whether freight, import duty, taxes and clearance fees are included. Do not assume a product quotation is a tax-paid delivered price, or that DDP or any other delivery term applies before written agreement.' },
      { title: 'Configuration, compatibility and documents', text: 'Confirm the full model and revision, resolution, frame rate, lens, interface, software, phone compatibility, accessories and power supply. Gas imaging also requires confirmation of target gas, lens and operating conditions. List documents or certificates needed for your destination. Series literature, catalog images and brand references are not proof of configuration-specific compliance or dealer authorization.' },
      { title: 'Delivery, warranty and support', text: 'Provide the required arrival date, acceptance procedure and warranty requirements. Production or preparation time, transit time, warranty provider and coverage, failure handling, return conditions and cross-border repair freight must be agreed before ordering. General catalog content does not replace order terms.' },
    ],
    checklistTitle: 'Include these details to reduce follow-up questions',
    checklist: 'Model and revision:\nApplication / target and operating conditions:\nEvaluation quantity / volume quantity:\nDestination country, city and postal code:\nEnd-user type:\nResolution, lens, interface and software requirements:\nAccessories, certificates or documents required:\nPreferred currency and payment process:\nShipping, clearance and tax requirements:\nRequired arrival date:\nAcceptance, warranty and support questions:',
    button: 'Start an RFQ with this checklist',
  }
}
