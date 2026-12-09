import type { ProductMetric } from '@/lib/products-api'

interface ProductMetricsProps {
  metrics: ProductMetric[]
  showMoreLabel: string
  showLessLabel: string
}

const visibleMetricCount = 3

function renderMetric(metric: ProductMetric) {
  return (
    <div key={`${metric.label}-${metric.value}`} className="product-detail-overview__metric">
      <span className="product-detail-overview__metric-value">{metric.value}</span>
      <p>{metric.label}</p>
    </div>
  )
}

export default function ProductMetrics({ metrics, showMoreLabel, showLessLabel }: ProductMetricsProps) {
  const additionalMetrics = metrics.slice(visibleMetricCount)

  return (
    <div className="product-detail-overview__metrics">
      {metrics.slice(0, visibleMetricCount).map(renderMetric)}
      {additionalMetrics.length > 0 && (
        <details className="product-detail-overview__more">
          <summary className="product-detail-overview__toggle">
            <span className="product-detail-overview__show-more">{showMoreLabel} ({additionalMetrics.length})</span>
            <span className="product-detail-overview__show-less">{showLessLabel}</span>
            <span className="fa fa-angle-down" aria-hidden="true"></span>
          </summary>
          <div className="product-detail-overview__metrics product-detail-overview__metrics--additional">
            {additionalMetrics.map(renderMetric)}
          </div>
        </details>
      )}
    </div>
  )
}
