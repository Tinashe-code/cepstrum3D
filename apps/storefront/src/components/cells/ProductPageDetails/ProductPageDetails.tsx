import { Card } from "@/components/atoms"
import { ShowMore } from "@/components/molecules"
import { isRichText, sanitizeRichText } from "@/lib/helpers/sanitize-rich-text"

/** Product description: the first few lines, with "Show More" for the rest. */
export const ProductPageDetails = ({ details }: { details: string }) => {
  if (!details) return null

  return (
    <Card className="px-4 rounded-none mb-4" data-testid="product-details-section">
      <h4 className="label-lg  mb-3">Description</h4>
      <ShowMore collapsedHeight={170} data-testid="product-details-show-more">
        {isRichText(details) ? (
          <div
            className="product-details"
            dangerouslySetInnerHTML={{ __html: sanitizeRichText(details) }}
            data-testid="product-details-content"
          />
        ) : (
          <div className="product-details whitespace-pre-line" data-testid="product-details-content">
            {details}
          </div>
        )}
      </ShowMore>
    </Card>
  )
}
