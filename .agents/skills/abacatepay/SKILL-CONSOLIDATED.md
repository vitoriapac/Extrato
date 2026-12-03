---
name: abacatepay-consolidated
description: Standalone consolidated skill for AbacatePay integration — all rules, examples, tools, and utilities inlined in a single file. No external references needed.
metadata:
  tags: abacatepay, payments, pix, subscriptions, webhooks, checkout
---

## When to use

Use this skill in two modes:

### 1. Integration Mode
When the user wants to **write code** to integrate AbacatePay into an application (TypeScript / Go). Use the rules, examples, and best practices below.

### 2. Agent Mode (Direct API)
When the user wants to **perform actions directly** — list customers, create checkouts, check balance, query MRR, etc. Execute the API via `curl` in the terminal. See the Agent Mode section below for all endpoints and templates.

---

## Rules: Agent Mode — Direct API Usage

When the user asks to **perform** an action (list, create, check, query, etc.) instead of **writing integration code**, execute the AbacatePay API directly via `curl`.

### Authentication

```bash
curl -s -H "Authorization: Bearer $ABACATEPAY_API_KEY" \
  https://api.abacatepay.com/v2/ENDPOINT
```

- Always ask for the API key if not provided and not found in environment variables.
- Check for `ABACATEPAY_API_KEY` in the shell environment or `.env` files before asking.

### Base URL

```
https://api.abacatepay.com/v2
```

### Response Format

All responses follow this structure:
```json
{
  "data": { },
  "error": null,
  "success": true
}
```

Monetary values are in **cents** (divide by 100 to display in BRL).

---

### Endpoints Reference

#### Store

**Get store info (balance, name)**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/store/get | jq
```

---

#### Customers

**List all customers**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/customers/list | jq
```

**Get a customer by ID**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/customers/CUSTOMER_ID | jq
```

**Create a customer**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "data": {
      "name": "Joao Silva",
      "email": "joao@email.com",
      "taxId": "12345678900",
      "cellphone": "11999999999"
    }
  }' \
  https://api.abacatepay.com/v2/customers/create | jq
```

**Delete a customer**
```bash
curl -s -X DELETE -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/customers/CUSTOMER_ID | jq
```

---

#### Products

**List products**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/products/list | jq
```

**Create a product**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "externalId": "prod-001",
    "name": "Plano Pro",
    "price": 2990,
    "currency": "BRL"
  }' \
  https://api.abacatepay.com/v2/products/create | jq
```

**Delete a product**
```bash
curl -s -X DELETE -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/products/PRODUCT_ID | jq
```

---

#### Checkouts

**Create a checkout (Pix)**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{"id": "PRODUCT_ID", "quantity": 1}],
    "customer": {
      "name": "Joao Silva",
      "email": "joao@email.com",
      "taxId": "12345678900"
    },
    "returnUrl": "https://meusite.com/obrigado",
    "completionUrl": "https://meusite.com/sucesso"
  }' \
  https://api.abacatepay.com/v2/checkouts/create | jq
```

---

#### Transparent Checkout (Pix QR Code direto)

**Create transparent transaction**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount": 1000}' \
  https://api.abacatepay.com/v2/transparents/create | jq
```

**Check transaction status**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/transparents/TRANSACTION_ID | jq
```

**Simulate payment (Dev mode only)**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  "https://api.abacatepay.com/v2/transparents/simulate-payment?id=TRANSACTION_ID" | jq
```

---

#### Subscriptions

**List subscriptions**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/subscriptions/list | jq
```

**Create a subscription product**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "externalId": "sub-001",
    "name": "Plano Mensal",
    "price": 2990,
    "frequency": {"cycle": "MONTHLY"},
    "currency": "BRL"
  }' \
  https://api.abacatepay.com/v2/subscriptions/create | jq
```

---

#### Coupons

**List coupons**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/coupons/list | jq
```

**Create a coupon**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "code": "DESCONTO20",
    "discountKind": "PERCENTAGE",
    "discount": 20,
    "maxRedeems": -1
  }' \
  https://api.abacatepay.com/v2/coupons/create | jq
```

**Toggle coupon (enable/disable)**
```bash
curl -s -X PATCH -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/coupons/COUPON_ID/toggle | jq
```

**Delete a coupon**
```bash
curl -s -X DELETE -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/coupons/COUPON_ID | jq
```

---

#### Payouts (Saques)

**List payouts**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/payouts/list | jq
```

**Create a payout**
```bash
curl -s -X POST -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"amount": 5000}' \
  https://api.abacatepay.com/v2/payouts/create | jq
```

**Get payout by ID**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/payouts/PAYOUT_ID | jq
```

---

#### MRR & Revenue

**Get MRR**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/mrr | jq
```

**Get revenue**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/revenue | jq
```

**Get merchant info**
```bash
curl -s -H "Authorization: Bearer $KEY" \
  https://api.abacatepay.com/v2/merchant-info | jq
```

---

### Agent Mode Guidelines

1. Always format monetary outputs: divide by 100 and show as `R$ X,XX`
2. Present lists in a readable table format when possible
3. Ask for confirmation before creating, deleting, or modifying resources
4. On errors, show the error message and suggest fixes
5. Use `jq` to parse and format JSON responses

---

## API Reference

This is a condensed API reference based on the OpenAPI. It covers the main endpoints for customers, coupons, products, checkouts, transparents, and payouts. All requests use Bearer token in the `Authorization` header and return `{data, error}`.

### Customers

#### POST /customers/create
- **Description**: Create new customer. Only `email` is required.
- **Body**:
  ```json
  {
    "email": "albuquerquesz@abacatepay.com",
    "name": "Victor Albuquerque",
    "cellphone": "(11) 4002-8922",
    "taxId": "123.456.789-01",
    "zipCode": "01310-100",
    "metadata": {"source": "landing-page"}
  }
  ```
- **Response 200**:
  ```json
  {
    "data": {"id": "cust_...", "email": "..."},
    "error": null
  }
  ```

#### GET /customers/list
- **Query Params**: `page` (default 1), `limit` (default 20, max 100).

#### GET /customers/get
- **Query Params**: `id` (required).

#### DELETE /customers/delete
- **Body**: `{"id": "cust_..."}`

### Coupons

#### POST /coupons/create
- **Body**:
  ```json
  {
    "code": "ABKT10",
    "discountType": "percentage",
    "value": 10,
    "maxRedemptions": 100,
    "expiresAt": "2025-12-31"
  }
  ```

#### GET /coupons/list
- **Query Params**: `page`, `limit`.

#### GET /coupons/get
- **Query Params**: `id`.

#### DELETE /coupons/delete
- **Body**: `{"id": "MY_COUPON"}`

#### PATCH /coupons/toggle
- **Body**: `{"id": "MY_COUPON"}`

### Products

#### POST /products/create
- **Body**:
  ```json
  {
    "externalId": "prod-123",
    "name": "Product Example",
    "price": 10000,
    "currency": "BRL",
    "description": "Description"
  }
  ```

#### GET /products/list
- **Query Params**: `page`, `limit`.

#### GET /products/get
- **Query Params**: `id` or `externalId`.

#### DELETE /products/delete
- **Body**: `{"id": "prod_..."}`

### Checkouts

#### POST /checkouts/create
- **Body**:
  ```json
  {
    "items": [{"id": "prod-1234", "quantity": 2}],
    "method": "PIX",
    "returnUrl": "https://site.com/back",
    "completionUrl": "https://site.com/success",
    "customerId": "cust_...",
    "customer": {
      "name": "Victor Albuquerque",
      "cellphone": "11 4002-8922",
      "email": "albuquerquesz@abacatepay.com",
      "taxId": "123.456.789-01"
    },
    "coupons": ["ABKT10"],
    "externalId": "your_id_123",
    "metadata": {"source": "campaign"}
  }
  ```

#### GET /checkouts/get
- **Query Params**: `id` (required).

#### GET /checkouts/list
- No specific parameters.

### Transparents (PIX QRCode)

#### POST /transparents/create
- **Body**:
  ```json
  {
    "amount": 10000,
    "expiresIn": 3600,
    "description": "Payment",
    "customer": {
      "name": "Victor Albuquerque",
      "cellphone": "(11) 4002-8922",
      "email": "albuquerquesz@abacatepay.com",
      "taxId": "123.456.789-01"
    },
    "metadata": {}
  }
  ```
- **Response 200**:
  ```json
  {
    "data": {
      "amount": 10000,
      "status": "PENDING",
      "brCode": "000201...",
      "brCodeBase64": "data:image/png;base64,...",
      "expiresAt": "2025-03-25T21:50:20.772Z"
    },
    "error": null
  }
  ```

#### GET /transparents/check
- **Query Params**: `id` (required).

#### POST /transparents/simulate-payment
- **Query Params**: `id`. Dev mode only.

### Payouts

#### POST /payouts/create
- **Body**:
  ```json
  {
    "amount": 10000,
    "externalId": "withdrawal-123",
    "description": "Withdrawal"
  }
  ```
- **Response 200**:
  ```json
  {
    "data": {
      "id": "txn_...",
      "status": "PENDING",
      "amount": 10000,
      "platformFee": 100,
      "externalId": "withdrawal-123"
    },
    "error": null
  }
  ```

#### GET /payouts/get
- **Query Params**: `externalId` (required).

### Common Schemas

- **Customer**: `id`, `email`, `name`, `cellphone`, `taxId`, `zipCode`, `metadata`, `createdAt`, `updatedAt`.
- **Coupon**: `id`, `code`, `discountType`, `value`, `maxRedemptions`, `expiresAt`, `active`, etc.
- **Product**: `id`, `externalId`, `name`, `price`, `currency`, `description`.
- **Billing**: `id`, `status`, `amount`, `items`, `customer`, `coupons`, `externalId`, `metadata`, `url`, `createdAt`.
- **PixQRCode**: `id`, `amount`, `status`, `brCode`, `brCodeBase64`, `expiresAt`.

---

## Rules: TypeScript

### Checkout (TS)

Checkouts are the simplest way to receive one-time payments.

#### Schema & Types

```typescript
interface CheckoutItem {
  id: string;      // Product ID
  quantity: number;
}

interface CreateCheckoutRequest {
  items: CheckoutItem[];
  customer: {
    name: string;
    email: string;
    taxId: string;    // CPF or CNPJ
    cellphone?: string;
  };
  externalId?: string; // Optional: Your internal order ID for linking/searching
  metadata?: Record<string, any>; // Optional: Extra data for your tracking
  returnUrl: string;    // Where to redirect after payment
  completionUrl: string; // Where to redirect after completion
}
```

#### Features
- Supports Pix and Credit Card.
- Hosted payment page.
- **Traceability**: `externalId` allows you to link Abacatepay transactions with your own system records (e.g., your Order ID). You can use it to search for payments using your own codes.

#### React Integration
For React applications, you can integrate checkout creation directly in components.

```tsx
const CheckoutComponent: React.FC<CheckoutProps> = ({
  items,
  customer,
  externalId,
  returnUrl,
  completionUrl,
}) => {
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateCheckout = async () => {
    setLoading(true);
    setError(null);
    try {
      const checkout = await abacate.checkouts.create({
        items,
        customer,
        externalId,
        returnUrl,
        completionUrl,
      });
      setCheckoutUrl(checkout.url);
    } catch (err: any) {
      setError(err.message || 'Failed to create checkout');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <button type="button" onClick={handleCreateCheckout} disabled={loading}>
        {loading ? 'Creating Checkout...' : 'Create Checkout'}
      </button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      {checkoutUrl && (
        <div>
          <p>Checkout created successfully!</p>
          <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
            Proceed to Payment
          </a>
        </div>
      )}
    </div>
  );
};
```

#### Error Handling and Edge Cases
- **Payment Declines**: Handle insufficient funds, invalid cards, etc., by notifying the user and offering alternatives.
- **Rate Limits**: Respect API rate limits.
- **Validation**: Validate inputs (e.g., email format, required fields) before API calls.
- **Fallbacks**: If checkout creation fails, provide manual payment options.

---

### Coupons (TS)

Manage discounts for your checkouts and subscriptions.

#### Operations
- **Create**: Create percentage or fixed value coupons.
- **List/Get**: Retrieve coupon details.
- **Toggle**: Enable/Disable a coupon.
- **Delete**: Remove a coupon.

---

### Customers (TS)

Manage your customers to reuse their data in future checkouts or subscriptions.

#### Operations
- **Create**: Add a new customer.
- **List**: Retrieve all customers (with pagination).
- **Get**: Retrieve a specific customer by ID.
- **Delete**: Remove a customer.

#### LGPD Compliance

When handling customer data:
- Obtain consent for data processing.
- Store only necessary data (e.g., email, name, tax ID).
- Implement data encryption and retention limits.
- Provide data portability and deletion options.

---

### MRR (TS)

Access public financial data (if enabled) for transparency or dashboards.

#### Operations
- **Get MRR**: Monthly Recurring Revenue.
- **Merchant Info**: Public merchant profile.
- **Revenue**: Total revenue metrics.

---

### Payouts (TS)

Automate the withdrawal of funds from your Abacatepay account to your bank account.

#### Operations
- **Create**: Request a payout.
- **Batch Create**: Request multiple payouts in a single request for efficiency.
- **List/Get**: Check status of payouts.

#### Error Handling
- **Declines**: Handle insufficient balance, bank issues.
- **Rate Limits**: Implement backoff for API limits.
- **Validation**: Ensure valid amount and bank details.
- **Logging**: Log payout statuses and errors.
- **Fallbacks**: Notify user and retry or escalate.

---

### Products (TS)

Products represent items in your catalog that can be used in checkouts or subscriptions.

#### Key Concepts
- **External ID**: A unique identifier from your system (e.g., SKU) to track products.
- **Caching**: Implement caching for list operations to reduce API calls and improve performance.
- **Integration**: Products are referenced in checkouts and subscriptions by their ID.

#### Operations

**Create a Product** using `abacate.products.create()` with required fields: `externalId`, `name`, `price`, `currency`.

```typescript
import AbacatePay from '@abacatepay/sdk';

const abacate = AbacatePay(process.env.ABACATEPAY_API_KEY);

export async function createProduct() {
  const product = await abacate.products.create({
    externalId: "prod-123",
    name: "Abacatinho",
    price: 2500, // in cents
    currency: "BRL"
  });
  console.log(product);
  return product;
}
```

**List Products** with caching:

```typescript
const cache = new Map<string, any>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export async function listProducts() {
  const cacheKey = 'products_list';
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log('Returning cached products');
    return cached.data;
  }
  const products = await abacate.products.list();
  cache.set(cacheKey, { data: products, timestamp: Date.now() });
  console.log(products);
  return products;
}
```

**Get a Product**:
```typescript
export async function getProduct(id: string) {
  const product = await abacate.products.get({ id });
  return product;
}
```

**Delete a Product**:
```typescript
export async function deleteProduct(id: string) {
  const result = await abacate.products.delete({ id });
  return result;
}
```

#### Best Practices
- **Validation**: Check for required fields and handle errors (e.g., duplicate externalId).
- **Caching**: Use TTL-based caching for lists to avoid rate limits.
- **Security**: Store API keys securely; validate responses.
- **Integration**: Link products to checkouts via metadata or externalId.

---

### Subscriptions (TS)

Handle recurring billing by creating products with defined frequencies (e.g., Monthly).

#### Operations
- **Create Product**: Define the recurring plan details.
- **List Products**: View available plans.

---

### Transparent Checkout (TS)

Process payments without redirecting the user away from your application.

#### Operations
- **Create**: Initiate a transparent transaction.
- **Simulate**: Test payment flows (Dev mode).
- **Check**: Verify transaction status.

```typescript
export async function createTransparent() {
  try {
    const customer = await abacate.transparents.create({ amount: 10000 });
    console.log("Created:", customer.id);
    return customer;
  } catch (error) {
    console.error("Error:", error);
    throw error;
  }
}

export async function simulateTransparent(id: string) {
  const simulated = await abacate.transparents.simulate({ id });
  return simulated;
}

export async function checkTransparent(id: string) {
  const result = await abacate.transparents.check({ id });
  return result;
}
```

---

### Webhooks (TS)

Webhooks allow your application to react to real-time events.

#### Available Events

| Event | Description |
|-------|-------------|
| `billing.paid` | Payment confirmed (Checkout and Transparent PIX) |
| `payout.done` | Withdrawal completed successfully |
| `payout.failed` | Withdrawal failed |

#### Setup via Dashboard

1. **Access the Dashboard**: Log in at [dashboard.abacatepay.com](https://dashboard.abacatepay.com).
2. **Navigate to Webhooks**: Go to Settings > Webhooks.
3. **Create a Webhook**: Click "Add Webhook", enter your endpoint URL, and select event types.
4. **Copy the Secret**: After saving, copy the generated secret for signature verification.
5. **Test**: Send a test event from the dashboard to verify your endpoint.

#### Express.js Example

```typescript
import express from 'express';
import AbacatePay from '@abacatepay/sdk';

const app = express();
const abacate = AbacatePay(process.env.ABACATEPAY_API_KEY);

app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const signature = req.headers['x-webhook-signature'] as string;
  const rawBody = req.body;

  try {
    const event = abacate.webhooks.verify(rawBody, signature);

    if (event.event === 'billing.paid') {
       console.log('Payment confirmed for:', event.data.billing.externalId);
    }
    if (event.event === 'payout.done') {
       console.log('Payout completed:', event.data.id);
    }
    if (event.event === 'payout.failed') {
       console.log('Payout failed:', event.data.id);
    }

    res.status(200).send('Webhook processed');
  } catch (err) {
    res.status(401).send('Invalid signature');
  }
});
```

#### Next.js App Router Example

```typescript
// app/api/webhook/route.ts
import { NextResponse } from 'next/server';
import AbacatePay from '@abacatepay/sdk';

const abacate = AbacatePay(process.env.ABACATEPAY_API_KEY);

export async function POST(req: Request) {
  const signature = req.headers.get('x-webhook-signature');
  const rawBody = await req.text();

  try {
    const event = abacate.webhooks.verify(rawBody, signature!);
    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
```

#### Traceability with Metadata
When you receive a webhook, use the `externalId` or `metadata` fields you sent during checkout creation to identify which user or order this event belongs to.

#### Handling Failures
- **Retries**: Implement retries with exponential backoff.
- **Idempotency**: Use event IDs to prevent duplicate processing.
- **Validation**: Verify payload structure before processing.
- **Logging**: Log all attempts and failures.
- **Fallbacks**: Queue failed webhooks or alert developers.

#### Monitoring Tips
- Log all incoming webhooks with timestamps, event types, and processing outcomes.
- Track success/failure rates using tools like Prometheus or DataDog.
- Set up alerts for high failure rates or missing events.
- Monitor retry attempts and implement exponential backoff.
- Ensure events are not processed multiple times by tracking event IDs.

---

### Security Best Practices (TS)

#### API Key Management

Abacatepay use API keys with the following format: `abc_<environment>_<hash>`

- **Development**: Keys starting with `abc_dev_...` should be used for testing.
- **Production**: Keys starting with `abc_prod_...` are for live transactions.

#### Rules for Keys
1. **Server-Side Only**: NEVER expose your `sk_...` (secret key) in frontend code, client-side JavaScript, or public repositories.
2. **Environment Variables**: Always store keys in environment variables (e.g., `.env` files, KMS, or CI/CD secrets).
3. **Rotation**: Rotate your keys immediately if you suspect a leak.

#### Backend-Only Operations
Operations that create checkouts, manage customers, or handle payouts MUST be performed from a secure backend environment.
- **Incorrect**: Calling `abacate.checkout.create` directly from a React component.
- **Correct**: React calls your API (e.g., `/api/checkout`), and your API calls Abacatepay.

#### LGPD Compliance
- Obtain explicit consent for data collection and processing.
- Minimize data collection to what's necessary.
- Implement data retention policies (e.g., delete after 2 years).
- Provide data access, rectification, and deletion rights.
- Encrypt sensitive data at rest and in transit.

#### Performance Optimizations
- **Caching Products**: Cache product lists using Redis or in-memory cache.
- **Batch Payouts**: Group multiple payouts in a single request.
- **Rate Limiting**: Implement client-side rate limiting.
- **Async Processing**: Handle webhooks and payouts asynchronously.

---

## Rules: Go

### Checkout (Go)

Checkouts are the simplest way to receive one-time payments.

#### Structs & Types

```go
type CheckoutItem struct {
	ID       string `json:"id"`
	Quantity int    `json:"quantity"`
}

type CreateCheckoutRequest struct {
	Items         []CheckoutItem         `json:"items"`
	Customer      Customer               `json:"customer"`
	ExternalID    string                 `json:"externalId,omitempty"`
	Metadata      map[string]interface{} `json:"metadata,omitempty"`
	ReturnURL     string                 `json:"returnUrl"`
	CompletionURL string                 `json:"completionUrl"`
}

type Customer struct {
	Name      string `json:"name"`
	Email     string `json:"email"`
	TaxID     string `json:"taxId"`
	Cellphone string `json:"cellphone,omitempty"`
}
```

#### Features
- Supports Pix and Credit Card.
- Hosted payment page.
- **Traceability**: `ExternalID` allows linking transactions with your system records.

#### Error Handling
- Use error returns for API calls.
- Implement logging for errors.
- For rate limits, check response headers and retry with backoff.

---

### Coupons (Go)

Manage discounts for your checkouts and subscriptions.

#### Operations
- **Create**: Create percentage or fixed value coupons.
- **List/Get**: Retrieve coupon details.
- **Toggle**: Enable/Disable a coupon.
- **Delete**: Remove a coupon.

Function signatures:
```go
func CreateCoupon(req CreateCouponRequest) (*CouponResponse, error)
func ListCoupons(page int, limit int) (*CouponListResponse, error)
func ToggleCoupon(id string) (*CouponResponse, error)
func DeleteCoupon(id string) error
```

---

### Customers (Go)

#### Operations
- **Create**: Add a new customer.
- **List**: Retrieve all customers (with pagination).
- **Get**: Retrieve a specific customer by ID.
- **Delete**: Remove a customer.

Function signatures:
```go
func CreateCustomer(data CustomerData, metadata map[string]interface{}) (*CustomerResponse, error)
func ListCustomers() (*CustomerListResponse, error)
func GetCustomer(id string) (*CustomerResponse, error)
func DeleteCustomer(id string) error
```

#### LGPD Compliance
Same as TS rules -- obtain consent, store only necessary data, implement encryption and retention limits.

---

### MRR (Go)

```go
func GetMRR() ([]byte, error)
func GetMerchantInfo() ([]byte, error)
```

---

### Payouts (Go)

```go
func CreatePayout(amount int, externalID string) (*PayoutResponse, error)
func BatchCreatePayouts(payouts []PayoutData) (*BatchPayoutResponse, error)
func ListPayouts(page int, limit int) (*PayoutListResponse, error)
```

---

### Products (Go)

#### Create a Product

```go
type CreateProductRequest struct {
    ExternalID string `json:"externalId"`
    Name       string `json:"name"`
    Price      int    `json:"price"`
    Currency   string `json:"currency"`
}

func CreateProduct(req CreateProductRequest) (*ProductResponse, error) {
    apiKey := os.Getenv("ABACATEPAY_API_KEY")
    jsonBody, _ := json.Marshal(req)

    reqAPI, _ := http.NewRequest("POST", BaseURL+"/products/create", bytes.NewBuffer(jsonBody))
    reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
    reqAPI.Header.Set("Content-Type", "application/json")

    client := &http.Client{Timeout: 10 * time.Second}
    resp, _ := client.Do(reqAPI)
    defer resp.Body.Close()

    if resp.StatusCode >= 400 {
        body, _ := io.ReadAll(resp.Body)
        return nil, fmt.Errorf("api error: %s", string(body))
    }

    var result ProductResponse
    json.NewDecoder(resp.Body).Decode(&result)
    return &result, nil
}
```

#### List Products (with caching)

```go
var cache = make(map[string]cacheEntry)
var cacheMutex sync.RWMutex
const cacheTTL = 5 * time.Minute

type cacheEntry struct {
    data      interface{}
    timestamp time.Time
}

func ListProducts(page, limit int) (*ProductListResponse, error) {
    cacheKey := fmt.Sprintf("products_list_%d_%d", page, limit)
    cacheMutex.RLock()
    entry, found := cache[cacheKey]
    cacheMutex.RUnlock()

    if found && time.Since(entry.timestamp) < cacheTTL {
        return entry.data.(*ProductListResponse), nil
    }

    // ... fetch from API, update cache ...
}
```

---

### Subscriptions (Go)

```go
func CreateSubscription(req CreateSubscriptionRequest) (*SubscriptionResponse, error)
func ListSubscriptions(page int, limit int) (*SubscriptionListResponse, error)
```

---

### Transparent Checkout (Go)

```go
func CreateTransparent(amount int) (*TransparentResponse, error)
func SimulateTransparent() (*TransparentResponse, error)
func CheckTransparentStatus() (*TransparentResponse, error)
```

---

### Webhooks (Go)

#### Setup via Dashboard
Same as TS -- configure in Settings > Webhooks in the dashboard.

#### Security
1. **Secret in Query**: Simple check (`?webhookSecret=...`).
2. **Robust HMAC Validation**:
   - Calculate `HMAC-SHA256(rawBody, secret)` and compare with `X-Webhook-Signature` using constant-time comparison.
   - Include timestamp validation to prevent replay attacks.
   - Store webhook secrets securely.

#### HMAC Example

```go
mac := hmac.New(sha256.New, []byte(secret))
mac.Write(bodyBytes)
expectedSignature := hex.EncodeToString(mac.Sum(nil))
```

#### Handling Failures
- **Retries**: Implement exponential backoff.
- **Idempotency**: Use event IDs to prevent duplicate processing.
- **Validation**: Verify payload structure before processing.
- **Logging**: Log all attempts and failures.

---

### Security Best Practices (Go)

#### Secure API Key Storage
- Use environment variables instead of hardcoding.
- Never commit keys to version control.
- Use secret management services like AWS Secrets Manager or HashiCorp Vault in production.
- Rotate keys regularly.

#### Robust HMAC Validation for Webhooks
- Use constant-time comparison to prevent timing attacks.
- Include timestamp checks to mitigate replay attacks (discard events older than 5 minutes).

#### LGPD Compliance
- Obtain explicit consent for data collection.
- Minimize data collection.
- Implement data retention policies.
- Encrypt sensitive data at rest and in transit.

#### Performance Optimizations
- Cache product lists with Redis or in-memory cache.
- Batch payouts when possible.
- Implement client-side rate limiting.
- Handle webhooks asynchronously.

---

## Examples: TypeScript

### examples/ts/checkout.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

// Define types for better type safety and LLM context
export type CheckoutItem = {
  id: string;
  quantity: number;
};

export type CheckoutCustomer = {
  name: string;
  email: string;
  cellphone: string;
  taxId: string;
};

export type Checkout = {
  id: string;
  externalId: string | null;
  amount: number;
  paidAmount: number | null;
  items: CheckoutItem[];
  devMode: boolean;
  customerId: string | null;
  returnUrl: string | null;
  completionUrl: string | null;
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED';
  url: string;
  expiresAt: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

/**
 * Creates a new checkout with items and customer details.
 * Handles validation, error scenarios, and logging.
 */
export async function createCheckout(items: CheckoutItem[] = [{ id: "prod_456", quantity: 2 }], customer: CheckoutCustomer = {
  name: "Victor Albuquerque",
  email: "contact@albuquerquesz.com.br",
  cellphone: "+5511999999999",
  taxId: "12345678900"
}): Promise<Checkout> {
  try {
    const checkout = await abacate.checkouts.create({
      items,
      customer,
      externalId: "pedido-123",
      returnUrl: "https://links.albuquerquesz.com.br",
      completionUrl: "https://me.albuquerquesz.com.br",
    });

    console.log("Checkout created:", checkout.url);
    return checkout;
  } catch (error: any) {
    console.error("Error creating checkout:", error.message);
    if (error.message.includes('rate limit')) {
      console.log("Rate limited, implement exponential backoff here");
    }
    if (error.message.includes('decline')) {
      console.log("Payment declined, notify user to try different method");
    }
    throw error;
  }
}

export async function listCheckouts(): Promise<any> {
  try {
    const checkouts = await abacate.checkouts.list();
    console.log("Checkouts retrieved:", checkouts.length, "items");
    return checkouts;
  } catch (error) {
    console.error("Error listing checkouts:", error);
    throw error;
  }
}

export async function getCheckout(id: string): Promise<Checkout> {
  try {
    const checkout = await abacate.checkouts.get({ id });
    console.log("Checkout retrieved:", checkout.url);
    return checkout;
  } catch (error) {
    console.error("Error getting checkout:", error);
    throw error;
  }
}
```

### examples/ts/checkout-react.tsx

```tsx
import React, { useState } from 'react';

/**
 * SECURITY WARNING:
 * Never call Abacatepay SDK directly from the frontend using your Secret Key (sk_...).
 * Instead, call your OWN backend API which then communicates with Abacatepay.
 */

interface CheckoutProps {
  items: any[];
  customer: any;
  externalId?: string;
}

const CheckoutComponent: React.FC<CheckoutProps> = ({
  items,
  customer,
  externalId,
}) => {
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateCheckout = async () => {
    setLoading(true);
    setError(null);
    try {
      // RECOMMENDED: Call your own backend endpoint
      const response = await fetch('/api/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, customer, externalId }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to create checkout');

      setCheckoutUrl(data.url);
    } catch (err: any) {
      setError(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 border rounded shadow-sm">
      <h3 className="text-lg font-bold mb-4">Complete your Purchase</h3>
      <button
        type="button"
        onClick={handleCreateCheckout}
        disabled={loading}
        className="bg-green-600 text-white px-4 py-2 rounded disabled:opacity-50"
      >
        {loading ? 'Processing...' : 'Pay with Pix / Card'}
      </button>

      {error && <p className="mt-2 text-red-500 text-sm">{error}</p>}

      {checkoutUrl && (
        <div className="mt-4">
          <p className="text-green-600 font-medium">Checkout ready!</p>
          <a
            href={checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 underline"
          >
            Click here to open the payment page
          </a>
        </div>
      )}
    </div>
  );
};

export default CheckoutComponent;

// Usage example in a Next.js page:
/*
import CheckoutComponent from './checkout-react';

export default function PaymentPage() {
  return (
    <CheckoutComponent
      items={[{ id: 'prod_456', quantity: 2 }]}
      customer={{
        name: 'Victor Albuquerque',
        email: 'contact@albuquerquesz.com',
        cellphone: '+5511999999999',
        taxId: '12345678900',
      }}
      externalId="pedido-123"
      returnUrl="https://links.albuquerquesz.com.br"
      completionUrl="https://me.albuquerquesz.com.br"
    />
  );
}
*/
```

### examples/ts/coupons.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type CouponRequest = {
  code: string;
  discountKind: "PERCENTAGE" | "FIXED";
  discount: number;
  maxRedeems: number;
  notes?: string;
  metadata?: Record<string, any>;
};

export type Coupon = {
  id: string;
  code: string;
  discountKind: "PERCENTAGE" | "FIXED";
  discount: number;
  maxRedeems: number;
  redeemsCount: number;
  notes: string | null;
  status: boolean;
  createdAt: string;
  updatedAt: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

export async function createCoupon(): Promise<Coupon> {
  try {
    const coupon = await abacate.coupons.create({
      code: "MY_COUPON",
      discountKind: "PERCENTAGE",
      discount: 10,
      maxRedeems: -1,
      notes: "Cupom de desconto especial",
      metadata: { campaign: "black-friday" }
    });
    console.log("Coupon created:", coupon.id);
    return coupon;
  } catch (error) {
    console.error("Error creating coupon:", error);
    throw error;
  }
}

export async function listCoupons(): Promise<Coupon[]> {
  try {
    const coupons = await abacate.coupons.list();
    console.log("Coupons retrieved:", coupons.length, "items");
    return coupons;
  } catch (error) {
    console.error("Error listing coupons:", error);
    throw error;
  }
}

export async function getCoupon(id: string): Promise<Coupon> {
  try {
    const coupon = await abacate.coupons.get({ id });
    console.log("Coupon retrieved:", coupon.id);
    return coupon;
  } catch (error) {
    console.error("Error getting coupon:", error);
    throw error;
  }
}
```

### examples/ts/customers.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type CustomerData = {
  email: string;
  taxId?: string;
  name?: string;
  cellphone?: string;
  zipCode?: string;
};

export type Customer = {
  id: string;
  email: string;
  taxId: string;
  name: string;
  cellphone?: string;
  zipCode?: string;
  createdAt: string;
  updatedAt: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

export async function createCustomer(): Promise<Customer> {
  try {
    const customer = await abacate.customers.create({
      data: {
        email: "customer@example.com",
        name: "Joao Silva",
        taxId: "12345678900",
        cellphone: "+5511999999999",
        zipCode: "01310-100"
      },
      metadata: { customField: "value" }
    });
    console.log("Customer created:", customer.id);
    return customer;
  } catch (error) {
    console.error("Error creating customer:", error);
    throw error;
  }
}

export async function listCustomers(): Promise<Customer[]> {
  try {
    const customers = await abacate.customers.list();
    console.log("Customers retrieved:", customers.length, "items");
    return customers;
  } catch (error) {
    console.error("Error listing customers:", error);
    throw error;
  }
}

export async function getCustomer(id: string): Promise<Customer> {
  try {
    const customer = await abacate.customers.get({ id });
    console.log("Customer retrieved:", customer.id);
    return customer;
  } catch (error) {
    console.error("Error getting customer:", error);
    throw error;
  }
}

export async function deleteCustomer(id: string): Promise<boolean> {
  try {
    const ok = await abacate.customers.delete({ id });
    console.log("Customer deleted:", id);
    return ok;
  } catch (error) {
    console.error("Error deleting customer:", error);
    throw error;
  }
}
```

### examples/ts/mrr.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type MrrData = {
  mrr: number;
  totalActiveSubscriptions: number;
};

export type MerchantInfo = {
  name: string;
  website: string;
  createdAt: string;
};

export type Transaction = {
  amount: number;
  count: number;
};

export type RevenueData = {
  totalRevenue: number;
  totalTransactions: number;
  transactionsPerDay: Record<string, Transaction>;
  revenue: number;
  currency: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

export async function getMRR(): Promise<MRRData[]> {
  try {
    const data = await abacate.mrr.get();
    console.log("MRR Data retrieved:", data.length, "entries");
    return data;
  } catch (error) {
    console.error('Error fetching MRR:', error);
    throw error;
  }
}

export async function getMerchantInfo(): Promise<MerchantInfo> {
  try {
    const data = await abacate.mrr.merchantInfo();
    console.log("Merchant Info retrieved:", data.name);
    return data;
  } catch (error) {
    console.error('Error fetching Merchant Info:', error);
    throw error;
  }
}

export async function getRevenue(): Promise<RevenueData[]> {
  try {
    const data = await abacate.mrr.revenue();
    console.log("Revenue Data retrieved:", data.length, "entries");
    return data;
  } catch (error) {
    console.error('Error fetching Revenue:', error);
    throw error;
  }
}
```

### examples/ts/payouts.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type PayoutRequest = {
  amount: number;
  externalId: string;
  description?: string;
};

export type Payout = {
  id: string;
  status: string;
  devMode: boolean;
  receiptUrl: string | null;
  amount: number;
  platformFree: number;
  externalId: string;
  createdAt: string;
  updatedAt?: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

export async function createPayout(): Promise<Payout> {
  try {
    const payout = await abacate.payouts.create({
      amount: 10000,
      externalId: "saque-123"
    });
    console.log("Payout created:", payout.id);
    return payout;
  } catch (error) {
    console.error("Error creating payout:", error);
    throw error;
  }
}

export async function listPayouts(page: number = 1, limit: number = 20): Promise<Payout[]> {
  try {
    const payouts = await abacate.payouts.list({ page, limit });
    console.log("Payouts retrieved:", payouts.length, "items");
    return payouts;
  } catch (error) {
    console.error("Error listing payouts:", error);
    throw error;
  }
}

export async function getPayout(id: string): Promise<Payout> {
  try {
    const payout = await abacate.payouts.get({ id });
    console.log("Payout retrieved:", payout.id);
    return payout;
  } catch (error) {
    console.error("Error getting payout:", error);
    throw error;
  }
}
```

### examples/ts/products.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type ProductData = {
  externalId: string;
  name: string;
  price: number;
  currency: string;
  description?: string;
};

export type Product = {
  id: string;
  externalId: string;
  name: string;
  description: string | null;
  price: number;
  devMode: boolean;
  currency: string;
  createdAt: string;
  updatedAt: string;
  status: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

const cache = new Map<string, { data: Product[]; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000;

export async function createProduct(): Promise<Product> {
  const product = await abacate.products.create({
    externalId: "prod-123",
    name: "Abacatinho",
    price: 2500,
    currency: "BRL"
  });
  console.log("Product created:", product);
  return product;
}

export async function listProducts(): Promise<Product[]> {
  const cacheKey = 'products_list';
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log('Returning cached products');
    return cached.data;
  }
  const products = await abacate.products.list();
  cache.set(cacheKey, { data: products, timestamp: Date.now() });
  console.log("Products retrieved:", products.length, "items");
  return products;
}

export async function getProduct(id: string): Promise<Product> {
  const product = await abacate.products.get({ id });
  console.log("Product retrieved:", product);
  return product;
}

export async function deleteProduct(id: string): Promise<boolean> {
  const result = await abacate.products.delete({ id });
  console.log("Product deleted:", id);
  return result;
}
```

### examples/ts/store.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type StoreBalance = {
  available: number;
  pending: number;
  blocked: number;
};

export type Store = {
  id: string;
  name: string;
  balance: StoreBalance;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

export async function getStore(): Promise<Store> {
  try {
    const store = await abacate.store.get();
    console.log("Store retrieved:", store.name);
    console.log("Available balance:", store.balance.available / 100, "BRL");
    return store;
  } catch (error) {
    console.error("Error getting store:", error);
    throw error;
  }
}
```

### examples/ts/subscriptions.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type SubscriptionFrequency = {
  cycle: string;
};

export type SubscriptionProduct = {
  externalId: string;
  name: string;
  price: number;
  frequency: SubscriptionFrequency;
  currency: string;
  description?: string;
  image?: string;
};

export type Subscription = {
  id: string;
  externalId: string;
  name: string;
  price: number;
  frequency: SubscriptionFrequency;
  currency: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

export async function createSubscription(): Promise<Subscription> {
  try {
    const subscription = await abacate.subscriptions.create({
      externalId: "prod-123",
      name: "Produto Exemplo",
      price: 10000,
      frequency: { cycle: "MONTHLY" },
      currency: "BRL",
      description: "Descricao do produto",
      image: "https://example.com/image.jpg"
    });
    console.log("Subscription product created:", subscription.id);
    return subscription;
  } catch (error) {
    console.error("Error creating subscription product:", error);
    throw error;
  }
}

export async function listSubscriptions(): Promise<Subscription[]> {
  try {
    const subscriptions = await abacate.subscriptions.list();
    console.log("Subscriptions retrieved:", subscriptions.length, "items");
    return subscriptions;
  } catch (error) {
    console.error("Error listing subscriptions:", error);
    throw error;
  }
}
```

### examples/ts/transparents.ts

```typescript
import { AbacatePay } from '@abacatepay/sdk';

export type TransparentRequest = {
  amount: number;
};

export type TransparentPayment = {
  id: string;
  amount: number;
  status: string;
  qrCode?: string;
  qrCodeText?: string;
  createdAt: string;
};

const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });

export async function createTransparent(): Promise<TransparentPayment> {
  try {
    const payment = await abacate.transparents.create({ amount: 10000 });
    console.log("Transparent payment created:", payment.id);
    return payment;
  } catch (error) {
    console.error("Error creating transparent payment:", error);
    throw error;
  }
}

export async function simulateTransparent(id: string): Promise<TransparentPayment> {
  try {
    const payment = await abacate.transparents.simulate({ id });
    console.log("Payment simulated:", payment.id);
    return payment;
  } catch (error) {
    console.error("Error simulating payment:", error);
    throw error;
  }
}

export async function checkTransparent(id: string): Promise<TransparentPayment> {
  try {
    const payment = await abacate.transparents.check({ id });
    console.log("Payment status checked:", payment.id, payment.status);
    return payment;
  } catch (error) {
    console.error("Error checking payment:", error);
    throw error;
  }
}
```

### examples/ts/webhook.ts

```typescript
import express from 'express';
import crypto from 'crypto';

const app = express();

app.use(express.json({
    verify: (req: any, res, buf) => {
        req.rawBody = buf;
    }
}));

const WEBHOOK_SECRET = process.env.ABACATEPAY_WEBHOOK_SECRET;

app.post('/webhooks/abacatepay', async (req, res) => {
    const signature = req.headers['x-webhook-signature'] as string;
    const timestamp = req.headers['x-webhook-timestamp'] as string;
    const secretFromQuery = req.query.webhookSecret as string;

    // Validation
    if (!req.body || !req.body.id) {
        console.error('Invalid payload structure');
        return res.status(400).send('Invalid payload');
    }

    if (secretFromQuery !== WEBHOOK_SECRET) {
        console.error('Invalid secret query');
        return res.status(401).send('Invalid secret query');
    }

    // Timestamp check to prevent replay attacks
    if (!timestamp || Math.abs(Date.now() / 1000 - parseInt(timestamp)) > 300) {
        console.error('Invalid or expired timestamp');
        return res.status(401).send('Invalid timestamp');
    }

    const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET as string);
    hmac.update(req.rawBody);
    const expectedSignature = hmac.digest('base64');

    // Constant-time comparison to prevent timing attacks
    if (!crypto.timingSafeEqual(Buffer.from(signature, 'base64'), Buffer.from(expectedSignature, 'base64'))) {
        console.error('Invalid signature');
        return res.status(401).send('Invalid signature');
    }

    const { event: eventType, id, data } = req.body;
    console.log('Received event:', eventType, 'ID:', id);

    try {
        if (processedEvents.has(id)) {
            console.log('Event already processed:', id);
            return res.status(200).send('Already processed');
        }

        if (eventType === 'billing.paid') {
            console.log('Payment confirmed for:', data.id);
            processedEvents.add(id);
        }

        res.status(200).send('OK');
    } catch (error: any) {
        console.error('Error processing webhook:', error.message);
        res.status(500).send('Processing failed');
    }
});
```

### examples/ts/remotion-mrr.tsx

```tsx
import React from 'react';
import { Folder, staticFile, continueRender, delayRender } from 'remotion';
import { Composition, getInputProps } from 'remotion';
import { getMRR } from './mrr';

const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MRRChart"
        component={MRRChart}
        durationInFrames={300}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};

const MRRChart: React.FC = () => {
  const [mrrData, setMrrData] = React.useState<any>(null);

  React.useEffect(() => {
    const fetchData = async () => {
      try {
        const data = await getMRR();
        setMrrData(data);
      } catch (error) {
        console.error('Error fetching MRR:', error);
      }
    };
    fetchData();
  }, []);

  if (!mrrData) {
    return <div>Loading...</div>;
  }

  const data = mrrData.months || [];

  return (
    <div style={{ backgroundColor: 'white', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <h1>Monthly Recurring Revenue</h1>
      <div style={{ display: 'flex', alignItems: 'end' }}>
        {data.map((item: any, index: number) => (
          <div key={index} style={{ margin: '0 10px', textAlign: 'center' }}>
            <div
              style={{
                width: '50px',
                height: `${item.value / 100}px`,
                backgroundColor: 'blue',
                transition: 'height 1s ease-in-out',
              }}
            />
            <p>{item.month}</p>
            <p>${item.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RemotionRoot;
```

---

## Examples: Go

### examples/go/main.go

```go
package main

// BaseURL is the base endpoint for the AbacatePay API v2.
const BaseURL = "https://api.abacatepay.com/v2"

// Pagination contains metadata about the list response.
type Pagination struct {
	Page       int `json:"page"`
	Limit      int `json:"limit"`
	Total      int `json:"total"`
	TotalPages int `json:"totalPages"`
}

// DefaultResponse is the generic wrapper for all API responses.
type DefaultResponse[T any] struct {
	Data       T           `json:"data"`
	Error      *string     `json:"error"`
	Pagination *Pagination `json:"pagination,omitempty"`
	Success    bool        `json:"success"`
}
```

### examples/go/checkout.go

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

type CreateCheckoutRequest struct {
	Items         []Item                 `json:"items"`
	CustomerID    string                 `json:"customerId,omitempty"`
	Customer      *CheckoutCustomer      `json:"customer,omitempty"`
	Coupons       *[]string              `json:"coupons,omitempty"`
	ExternalID    string                 `json:"externalId,omitempty"`
	ReturnURL     string                 `json:"returnUrl,omitempty"`
	CompletionURL string                 `json:"completionUrl,omitempty"`
	Metadata      map[string]interface{} `json:"metadata,omitempty"`
}

type Item struct {
	ID       string `json:"id"`
	Quantity int    `json:"quantity"`
}

type CheckoutCustomer struct {
	Name      string `json:"name"`
	Email     string `json:"email"`
	Cellphone string `json:"cellphone"`
	TaxID     string `json:"taxId"`
}

type Checkout struct {
	ID            string  `json:"id"`
	ExternalID    *string `json:"externalId"`
	Amount        int     `json:"amount"`
	PaidAmount    *int    `json:"paidAmount"`
	Items         []Item  `json:"items"`
	DevMode       bool    `json:"devMode"`
	CustomerID    *string `json:"customerId"`
	ReturnURL     *string `json:"returnUrl"`
	CompletionURL *string `json:"completionUrl"`
	Status        string  `json:"status"`
	URL           string  `json:"url"`
	ExpiresAt     string  `json:"expiresAt"`
}

func CreateCheckout(items []Item, customer *CheckoutCustomer) (*DefaultResponse[Checkout], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}

	reqBody := CreateCheckoutRequest{
		Items:         items,
		Customer:      customer,
		ReturnURL:     "https://docs.abacatepay.com/back",
		CompletionURL: "https://yoursite.com/success",
	}

	jsonBody, err := json.Marshal(reqBody)
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequest("POST", BaseURL+"/checkouts/create", bytes.NewBuffer(jsonBody))
	if err != nil {
		return nil, err
	}

	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode == 429 {
		fmt.Println("Rate limited, retrying with backoff...")
		time.Sleep(2 * time.Second)
		return CreateCheckout(items, customer)
	}

	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		if strings.Contains(string(body), "decline") {
			return nil, fmt.Errorf("payment declined: %s", string(body))
		}
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}

	var result DefaultResponse[Checkout]
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}

	return &result, nil
}

func ListCheckouts(page int, limit int) (*DefaultResponse[[]Checkout], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}

	url := fmt.Sprintf("%s/checkouts/list?page=%d&limit=%d", BaseURL, page, limit)
	reqAPI, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, err
	}
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}

	var result DefaultResponse[[]Checkout]
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}

	return &result, nil
}

func GetCheckout(id string) (*DefaultResponse[Checkout], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}

	url := fmt.Sprintf("%s/checkouts/get?id=%s", BaseURL, id)
	reqAPI, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, err
	}
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}

	var result DefaultResponse[Checkout]
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}

	return &result, nil
}
```

### examples/go/coupons.go

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type CreateCouponRequest struct {
	Code         string                 `json:"code"`
	DiscountKind string                 `json:"discountKind"`
	Discount     int                    `json:"discount"`
	MaxRedeems   int                    `json:"maxRedeems"`
	Notes        string                 `json:"notes,omitempty"`
	Metadata     map[string]interface{} `json:"metadata,omitempty"`
}

type Coupon struct {
	ID           string `json:"id"`
	Code         string `json:"code"`
	DiscountKind string `json:"discountKind"`
	Discount     int    `json:"discount"`
	MaxRedeems   int    `json:"maxRedeems"`
	RedeemsCount int    `json:"redeemsCount"`
	Notes        string `json:"notes,omitempty"`
	Status       bool   `json:"status"`
	CreatedAt    string `json:"createdAt"`
	UpdatedAt    string `json:"updatedAt"`
}

type CouponActionRequest struct {
	ID string `json:"id"`
}

func CreateCoupon(req CreateCouponRequest) (*DefaultResponse[Coupon], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	jsonBody, _ := json.Marshal(req)
	reqAPI, _ := http.NewRequest("POST", BaseURL+"/coupons/create", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Coupon]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func ListCoupons(page int, limit int) (*DefaultResponse[[]Coupon], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/coupons/list?page=%d&limit=%d", BaseURL, page, limit)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[[]Coupon]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func GetCoupon(id string) (*DefaultResponse[Coupon], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/coupons/get?id=%s", BaseURL, id)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Coupon]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func DeleteCoupon(id string) error {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := CouponActionRequest{ID: id}
	jsonBody, _ := json.Marshal(reqBody)
	reqAPI, _ := http.NewRequest("DELETE", BaseURL+"/coupons/delete", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	return nil
}

func ToggleCoupon(id string) (*DefaultResponse[Coupon], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := CouponActionRequest{ID: id}
	jsonBody, _ := json.Marshal(reqBody)
	reqAPI, _ := http.NewRequest("PATCH", BaseURL+"/coupons/toggle", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Coupon]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}
```

### examples/go/customers.go

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type CreateCustomerRequest struct {
	Data     CustomerData           `json:"data"`
	Metadata map[string]interface{} `json:"metadata,omitempty"`
}

type CustomerData struct {
	Email     string `json:"email"`
	TaxID     string `json:"taxId,omitempty"`
	Name      string `json:"name,omitempty"`
	Cellphone string `json:"cellphone,omitempty"`
	ZipCode   string `json:"zipCode,omitempty"`
}

type Customer struct {
	ID        string `json:"id"`
	Email     string `json:"email"`
	TaxID     string `json:"taxId"`
	Name      string `json:"name"`
	Cellphone string `json:"cellphone,omitempty"`
	ZipCode   string `json:"zipCode,omitempty"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

type CustomerActionRequest struct {
	ID string `json:"id"`
}

func CreateCustomer(data CustomerData, metadata map[string]interface{}) (*DefaultResponse[Customer], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := CreateCustomerRequest{Data: data, Metadata: metadata}
	jsonBody, _ := json.Marshal(reqBody)
	req, _ := http.NewRequest("POST", BaseURL+"/customers/create", bytes.NewBuffer(jsonBody))
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Customer]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func ListCustomers() (*DefaultResponse[[]Customer], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	req, _ := http.NewRequest("GET", BaseURL+"/customers/list", nil)
	req.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[[]Customer]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func GetCustomer(id string) (*DefaultResponse[Customer], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/customers/get?id=%s", BaseURL, id)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Customer]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func DeleteCustomer(id string) error {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := CustomerActionRequest{ID: id}
	jsonBody, _ := json.Marshal(reqBody)
	reqAPI, _ := http.NewRequest("DELETE", BaseURL+"/customers/delete", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	return nil
}
```

### examples/go/mrr.go

```go
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type MrrData struct {
	MRR                      float64 `json:"mrr"`
	TotalActiveSubscriptions int     `json:"totalActiveSubscriptions"`
}

type MerchantInfo struct {
	Name      string `json:"name"`
	Website   string `json:"website"`
	CreatedAt string `json:"createdAt"`
}

type Transaction struct {
	Amount int `json:"amount"`
	Count  int `json:"count"`
}

type RevenueData struct {
	TotalRevenue       int                    `json:"totalRevenue"`
	TotalTransactions  int                    `json:"totalTransactions"`
	TransactionsPerDay map[string]Transaction `json:"transactionsPerDay"`
	Revenue            float64                `json:"revenue"`
	Currency           string                 `json:"currency"`
}

var MRRBaseURL = BaseURL + "/public-mrr"

func GetMRR() (*DefaultResponse[[]MrrData], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	req, _ := http.NewRequest("GET", MRRBaseURL+"/mrr", nil)
	req.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[[]MrrData]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func GetMerchantInfo() (*DefaultResponse[MerchantInfo], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	req, _ := http.NewRequest("GET", MRRBaseURL+"/merchant-info", nil)
	req.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[MerchantInfo]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func GetRevenue() (*DefaultResponse[[]RevenueData], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	req, _ := http.NewRequest("GET", MRRBaseURL+"/revenue", nil)
	req.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[[]RevenueData]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}
```

### examples/go/payouts.go

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type CreatePayoutRequest struct {
	Amount      int     `json:"amount"`
	ExternalID  string  `json:"externalId"`
	Description *string `json:"description,omitempty"`
}

type Payout struct {
	ID           string  `json:"id"`
	Status       string  `json:"status"`
	DevMode      bool    `json:"devMode"`
	ReceiptURL   *string `json:"receiptUrl"`
	Amount       int     `json:"amount"`
	PlatformFree int     `json:"platformFree"`
	ExternalID   string  `json:"externalId"`
	CreatedAt    string  `json:"createdAt"`
	UpdatedAt    string  `json:"updatedAt,omitempty"`
}

func CreatePayout(amount int, externalID string) (*DefaultResponse[Payout], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := CreatePayoutRequest{Amount: amount, ExternalID: externalID}
	jsonBody, _ := json.Marshal(reqBody)
	reqAPI, _ := http.NewRequest("POST", BaseURL+"/payouts/create", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Payout]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func GetPayout(id string) (*DefaultResponse[Payout], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/payouts/get?id=%s", BaseURL, id)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Payout]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func ListPayouts(page int, limit int) (*DefaultResponse[[]Payout], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/payouts/list?page=%d&limit=%d", BaseURL, page, limit)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[[]Payout]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}
```

### examples/go/products.go

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type CreateProductRequest struct {
	ExternalID  string  `json:"externalId"`
	Name        string  `json:"name"`
	Price       int     `json:"price"`
	Currency    string  `json:"currency"`
	Description *string `json:"description,omitempty"`
}

type Product struct {
	ID          string  `json:"id"`
	ExternalID  string  `json:"externalId"`
	Name        string  `json:"name"`
	Description *string `json:"description"`
	Price       int     `json:"price"`
	DevMode     bool    `json:"devMode"`
	Currency    string  `json:"currency"`
	CreatedAt   string  `json:"createdAt"`
	UpdatedAt   string  `json:"updatedAt"`
	Status      string  `json:"status"`
}

type ProductActionRequest struct {
	ID string `json:"id"`
}

func CreateProduct(req CreateProductRequest) (*DefaultResponse[Product], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	jsonBody, _ := json.Marshal(req)
	reqAPI, _ := http.NewRequest("POST", BaseURL+"/products/create", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Product]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func ListProducts(page int, limit int) (*DefaultResponse[[]Product], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/products/list?page=%d&limit=%d", BaseURL, page, limit)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[[]Product]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func GetProduct(id string) (*DefaultResponse[Product], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/products/get?id=%s", BaseURL, id)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Product]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func DeleteProduct(id string) error {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := ProductActionRequest{ID: id}
	jsonBody, _ := json.Marshal(reqBody)
	reqAPI, _ := http.NewRequest("DELETE", BaseURL+"/products/delete", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	return nil
}
```

### examples/go/subscriptions.go

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type SubscriptionFrequency struct {
	Cycle string `json:"cycle"`
}

type CreateSubscriptionRequest struct {
	ExternalID  string                `json:"externalId"`
	Name        string                `json:"name"`
	Price       int                   `json:"price"`
	Frequency   SubscriptionFrequency `json:"frequency"`
	Currency    string                `json:"currency"`
	Description string                `json:"description,omitempty"`
	Image       string                `json:"image,omitempty"`
}

type Subscription struct {
	ID         string                `json:"id"`
	ExternalID string                `json:"externalId"`
	Name       string                `json:"name"`
	Price      int                   `json:"price"`
	Frequency  SubscriptionFrequency `json:"frequency"`
	Currency   string                `json:"currency"`
	Status     string                `json:"status"`
	CreatedAt  string                `json:"createdAt"`
	UpdatedAt  string                `json:"updatedAt"`
}

func CreateSubscription(req CreateSubscriptionRequest) (*DefaultResponse[Subscription], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	jsonBody, _ := json.Marshal(req)
	reqAPI, _ := http.NewRequest("POST", BaseURL+"/subscriptions/create", bytes.NewBuffer(jsonBody))
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	reqAPI.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Subscription]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func ListSubscriptions(page int, limit int) (*DefaultResponse[[]Subscription], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/subscriptions/list?page=%d&limit=%d", BaseURL, page, limit)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[[]Subscription]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}
```

### examples/go/transparents.go

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type CreateTransparentRequest struct {
	Data     TransparentData        `json:"data"`
	Metadata map[string]interface{} `json:"metadata,omitempty"`
}

type TransparentData struct {
	Amount int     `json:"amount"`
	Status *string `json:"status,omitempty"`
}

type TransparentPayment struct {
	ID         string `json:"id"`
	Amount     int    `json:"amount"`
	Status     string `json:"status"`
	QRCode     string `json:"qrCode,omitempty"`
	QRCodeText string `json:"qrCodeText,omitempty"`
	CreatedAt  string `json:"createdAt"`
}

func CreateTransparent(amount int) (*DefaultResponse[TransparentPayment], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := CreateTransparentRequest{Data: TransparentData{Amount: amount}}
	jsonBody, _ := json.Marshal(reqBody)
	req, _ := http.NewRequest("POST", BaseURL+"/transparents/create", bytes.NewBuffer(jsonBody))
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("api error: status %d", resp.StatusCode)
	}
	var result DefaultResponse[TransparentPayment]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func SimulateTransparent() (*DefaultResponse[TransparentPayment], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	reqBody := map[string]interface{}{"metadata": map[string]interface{}{}}
	jsonBody, _ := json.Marshal(reqBody)
	req, _ := http.NewRequest("POST", BaseURL+"/transparents/simulate-payment", bytes.NewBuffer(jsonBody))
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[TransparentPayment]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}

func CheckTransparentStatus() (*DefaultResponse[TransparentPayment], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	req, _ := http.NewRequest("GET", BaseURL+"/transparents/check", nil)
	req.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[TransparentPayment]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}
```

### examples/go/webhook.go

```go
package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"time"
)

var processedEvents = make(map[string]bool)

func webhookHandler(w http.ResponseWriter, r *http.Request) {
	secret := os.Getenv("ABACATEPAY_WEBHOOK_SECRET")

	querySecret := r.URL.Query().Get("webhookSecret")
	if querySecret != secret {
		fmt.Println("Invalid secret query")
		http.Error(w, "Invalid secret query", http.StatusUnauthorized)
		return
	}

	bodyBytes, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "Error reading body", http.StatusBadRequest)
		return
	}
	defer r.Body.Close()

	var event map[string]interface{}
	if err := json.Unmarshal(bodyBytes, &event); err != nil || event["id"] == nil {
		http.Error(w, "Invalid payload", http.StatusBadRequest)
		return
	}

	timestampStr := r.Header.Get("X-Webhook-Timestamp")
	if timestampStr == "" {
		http.Error(w, "Missing timestamp", http.StatusUnauthorized)
		return
	}
	timestamp, err := strconv.ParseInt(timestampStr, 10, 64)
	if err != nil || time.Now().Unix()-timestamp > 300 {
		http.Error(w, "Invalid timestamp", http.StatusUnauthorized)
		return
	}

	signature := r.Header.Get("X-Webhook-Signature")
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(bodyBytes)
	expectedSignature := base64.StdEncoding.EncodeToString(mac.Sum(nil))

	if subtle.ConstantTimeCompare([]byte(signature), []byte(expectedSignature)) != 1 {
		http.Error(w, "Invalid signature", http.StatusUnauthorized)
		return
	}

	eventID := event["id"].(string)
	eventType := event["event"].(string)

	if processedEvents[eventID] {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte("Already processed"))
		return
	}

	if eventType == "billing.paid" {
		fmt.Println("Payment confirmed for:", event["data"].(map[string]interface{})["id"])
		processedEvents[eventID] = true
		w.WriteHeader(http.StatusOK)
		w.Write([]byte("OK"))
	} else {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte("OK"))
	}
}
```

### examples/go/stores.go

```go
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

type Store struct {
	ID      string      `json:"id"`
	Name    string      `json:"name"`
	Balance BalanceBody `json:"balance"`
}

type BalanceBody struct {
	Available int `json:"available"`
	Pending   int `json:"pending"`
	Blocked   int `json:"blocked"`
}

func GetStore(id string) (*DefaultResponse[Store], error) {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	if apiKey == "" {
		return nil, fmt.Errorf("ABACATEPAY_API_KEY not set")
	}
	url := fmt.Sprintf("%s/checkouts/get?id=%s", BaseURL, id)
	reqAPI, _ := http.NewRequest("GET", url, nil)
	reqAPI.Header.Set("Authorization", "Bearer "+apiKey)
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(reqAPI)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("api error: status %d - %s", resp.StatusCode, string(body))
	}
	var result DefaultResponse[Store]
	json.NewDecoder(resp.Body).Decode(&result)
	return &result, nil
}
```

---

## Tools

### Authentication (API Keys)

API keys are managed directly through the dashboard. With them, you can:
- View all active keys
- Create new keys for different projects
- Revoke compromised keys or those no longer in use

#### Dev Mode vs Production
All requests use the same endpoint (`https://api.abacatepay.com`). The environment is defined **by the key used**:
- Keys created in **Dev mode** -> simulated transactions
- Keys created in **Production** -> real transactions

#### Creating an API Key
1. Log in at [dashboard.abacatepay.com](https://dashboard.abacatepay.com).
2. Go to Settings > API Keys.
3. Click "Create API Key" and choose the environment.
4. Copy the key -- it won't be shown again.

#### Using API Keys

```bash
curl -X GET "https://api.abacatepay.com/v2/customers/list" \
  -H "Authorization: Bearer YOUR_API_KEY"
```

```typescript
// Node.js SDK
import { AbacatePay } from '@abacatepay/sdk';
const abacate = AbacatePay({ secret: process.env.ABACATEPAY_API_KEY });
```

```go
// Go
apiKey := os.Getenv("ABACATEPAY_API_KEY")
client, err := abacatepay.New(&abacatepay.ClientConfig{
    ApiKey: apiKey,
})
```

#### Security Best Practices
- Never commit keys to version control
- Use environment variables to store keys
- Rotate keys regularly and revoke unused ones
- Monitor API usage through the dashboard
- Use separate keys for different environments/projects

---

### CLI

The **AbacatePay CLI** is the official command-line tool for interacting with the platform directly from the terminal.

#### Main Capabilities
- **Authentication**: OAuth login, multiple profiles, and session management.
- **Webhooks**: Listen, forward, and debug webhooks in real-time.
- **Payments**: Create, query, and simulate charges from the terminal.
- **Automation**: JSON output, non-interactive, and scriptable.

#### Installation

```bash
# Go (recommended)
go install github.com/AbacatePay/abacatepay-cli@latest

# Homebrew (macOS / Linux)
brew install --build-from-source github.com/AbacatePay/abacatepay-cli
```

#### Quick Start

```bash
# 1. Authenticate
abacatepay login

# 2. Start the listener
abacatepay listen --forward-to http://localhost:3000/webhooks/abacatepay

# 3. Create a test charge
abacatepay payments create pix
```

---

### Dev Mode

**Dev mode** is AbacatePay's testing environment. When you create your account, you start in Dev mode. In this environment:
- Payments are **simulated**
- Nothing is actually charged
- You can test as many times as you want
- Tests don't affect production data

#### How to Use
1. Sign up at [dashboard.abacatepay.com](https://dashboard.abacatepay.com) -- you're automatically in Dev mode.
2. Generate API Keys for Dev mode.
3. Use the API or SDKs with your Dev keys.
4. Simulate payments through the dashboard.

#### Transitioning to Production
1. Create Production Keys in the dashboard.
2. Update your code with Production keys.
3. Test with small amounts.
4. Go Live and monitor.

---

### Ecosystem

The AbacatePay ecosystem brings together **open source projects** that expand, facilitate, or customize integration with the payment platform.

#### What You Find
- **Official Projects**: SDKs, CLI, templates, webhooks & dev tools
- **Community Projects**: Framework integrations, CMS plugins, UI kits, testing tools

---

### Subscription Items

Subscription items represent individual products or services included in a subscription plan.

```typescript
interface SubscriptionItem {
  id: string;
  productId: string;
  quantity: number;
  price: number;       // Unit price in cents
  metadata?: object;
}
```

#### Adding Items to Subscriptions

```typescript
const subscription = await abacate.subscriptions.create({
  customerId: "cust_123",
  items: [{ productId: "prod_456", quantity: 1 }],
  frequency: { cycle: "MONTHLY" }
});
```

#### Updating Items

```typescript
await abacate.subscriptions.update(subscriptionId, {
  items: [
    { productId: "prod_456", quantity: 2 },
    { productId: "prod_789", quantity: 1 }
  ]
});
```

---

### No-Code / Low-Code Integration

AbacatePay supports no-code and low-code integrations:
- **Dashboard Integration**: Manual payment creation, payment links
- **Third-Party Platforms**: Zapier, Make, Bubble connectors
- **CMS Plugins**: WordPress, Shopify apps
- **E-commerce**: WooCommerce, Magento, PrestaShop

---

### Going to Production

#### Verification Process
When migrating to production, complete account verification. Our team validates your project against terms of use.

#### Account Verification Steps
1. Access Production Mode in the dashboard.
2. Submit required documents.
3. Wait for approval (1-3 business days).
4. Generate Production Keys.
5. Update your integration.

#### Security Checklist
- Use HTTPS for all webhook endpoints
- Implement proper error handling and logging
- Set up monitoring and alerts
- Test with small amounts first
- Have a rollback plan

---

### REST Client (@abacatepay/rest)

A **lightweight, fast, and fully typed REST client** for consuming the AbacatePay API directly.

#### Installation

```bash
npm install @abacatepay/rest
```

#### Usage

```ts
import { REST } from '@abacatepay/rest';

const client = new REST({
    secret: process.env.ABACATEPAY_API_KEY!,
});

const pix = await client.post('/transparents/simulate-payment', {
    query: { id: 'pix_char_123456' },
});
```

#### Advanced Configuration

```ts
const client = new REST({
    secret: 'your-api-key',
    baseURL: 'https://api.abacatepay.com/v2',
    timeout: 10000,
    retries: 3,
    backoff: 'exponential',
});
```

#### Methods
- `client.get(path, options)`
- `client.post(path, body, options)`
- `client.put(path, body, options)`
- `client.patch(path, body, options)`
- `client.delete(path, options)`

---

### SDKs

#### Node.js SDK (@abacatepay/sdk)

```bash
npm install @abacatepay/sdk
```

```ts
import { AbacatePay } from "@abacatepay/sdk";
const abacate = AbacatePay({ secret: "API_KEY" });

// Create a checkout
const checkout = await abacate.checkouts.create({
    items: [{ id: "item_abc123", quantity: 2 }],
    customerId: "cust_987"
});

// Verify webhook
const event = abacate.webhooks.verify(rawBody, signature);
```

#### Go SDK (Direct HTTP)

Use Go's standard `net/http` package since the official SDK is not yet updated for v2.

```go
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
)

const BaseURL = "https://api.abacatepay.com/v2"

func main() {
	apiKey := os.Getenv("ABACATEPAY_API_KEY")
	// Use the API...
}
```

---

### Getting Started (Quickstart)

#### Prerequisites
- An AbacatePay account
- An API key (created in the dashboard)
- Basic knowledge of HTTP and JSON

#### Step 1: Get Your API Key
1. Log in to the [dashboard](https://dashboard.abacatepay.com)
2. Navigate to integrations and click "Create Key"
3. Copy and store the key securely

#### Step 2: Make Your First Request

```bash
curl -X POST "https://api.abacatepay.com/v2/checkouts/create" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{"id": "item_1", "quantity": 1}],
    "customer": {
      "name": "Victor Albuquerque",
      "email": "albuquerquesz@abacatepay.com"
    },
    "returnUrl": "https://example.com/success",
    "completionUrl": "https://example.com/complete"
  }'
```

#### Step 3: Handle the Response

```json
{
  "data": {
    "id": "bill_123456789",
    "amount": 10000,
    "currency": "BRL",
    "status": "pending",
    "checkoutUrl": "https://pay.abacatepay.com/bill_123456789",
    "expiresAt": "2023-12-31T23:59:59Z"
  },
  "error": null,
  "success": true
}
```

---

### Store Information

The **Store** represents your account in AbacatePay.

```json
{
  "id": "store_123456",
  "name": "My Online Store",
  "balance": {
    "available": 15000,
    "pending": 5000,
    "blocked": 2000
  }
}
```

All balance values are in **cents** (divide by 100 for reais).

```typescript
const store = await abacate.store.get();
console.log(`Available balance: R$ ${store.balance.available / 100}`);
```

```go
store, err := client.Store.Get(context.Background())
fmt.Printf("Available balance: R$ %.2f\n", float64(store.Balance.Available)/100)
```

---

### Theme

The **AbacatePay Theme** is the official theme, designed for VS Code, IntelliJ, and Neovim with a **green-first** approach.

#### VS Code
```bash
code --install-extension abacatepay.abacatepay-theme
```

#### Neovim
```lua
use 'abacatepay/abacatepay-theme-nvim'
require('abacatepay-theme').setup({ style = 'dark', transparent = false })
```

---

### API Types (@abacatepay/types)

Official typings and modern helpers for the AbacatePay API.

```bash
npm install @abacatepay/types
```

```ts
import { APICustomer, APICustomerCreate, APICustomerList } from '@abacatepay/types/v2';
import { APICheckout, APICheckoutCreate } from '@abacatepay/types/v2';
import { APIWebhookEvent, APIWebhookEventType } from '@abacatepay/types/v2';
```

---

### Zod Schemas (@abacatepay/zod)

All public schemas of the AbacatePay API using Zod for runtime validation and OpenAPI generation.

```bash
npm install @abacatepay/zod
```

```ts
import { APICustomerCreate } from '@abacatepay/zod/v2';

const result = APICustomerCreate.safeParse(customerData);
if (result.success) {
  console.log('Valid customer:', result.data);
} else {
  console.error('Validation errors:', result.error.issues);
}
```

#### Framework Integration (Elysia)

```ts
import { Elysia } from 'elysia';
import { APICustomerCreate } from '@abacatepay/zod/v2';

const app = new Elysia()
  .post('/customers', ({ body }) => {
    return { success: true };
  }, { body: APICustomerCreate });
```

---

## Utils

### FAQ

1. **How to get support faster?**
   Send an email to *help@abacatepay.com* or use the support chat on [abacatepay.com](https://www.abacatepay.com/). Discord: https://discord.com/channels/1303726278670553158/1303730939490336819

2. **Does AbacatePay support bank slips and credit cards?**
   From *v2* you can use *Credit Card* and *Bank Slips*, in addition to *PIX* supported since v1.

3. **Can I reverse or refund a payment?**
   Currently reversals/refunds are not supported, planned for future updates.

4. **Does AbacatePay support currencies other than Real?**
   Only BRL is supported currently.

5. **What is the PIX and credit card fee?**
   PIX: *R$ 0.80* per transaction. Credit card: *3.50%* + *R$ 0.60* per transaction.

6. **Where can I find the documentation or official GitHub?**
   Docs: [docs.abacatepay.com](https://docs.abacatepay.com). GitHub: [github.com/AbacatePay](https://github.com/AbacatePay).

---

### Glossary

#### Authentication and Security
- **Bearer Token**: API key sent in the HTTP header `Authorization: Bearer your_api_key`.
- **Webhook Secret**: Unique string to validate webhooks came from AbacatePay.

#### Environments and Modes
- **Dev Mode**: Testing environment with simulated transactions.
- **Sandbox**: Same as Dev Mode -- determined by the API key used.
- **Production**: Real environment with real money.

#### Payments and Charges
- **Checkout**: Secure page for payment. Two types: **Integrated** (AbacatePay-hosted URL) and **Transparent** (PIX QRCode in your app).
- **Payment Gateway**: Intermediate platform processing payments.
- **Payout**: Money transfer from your AbacatePay account to another account.

#### Data Structure
- **External ID**: Your system's unique identifier for linking transactions.
- **Metadata**: Additional custom data attached to transactions/customers/products.
- **Tax ID**: Brazilian CPF (individuals) or CNPJ (companies).

#### Metrics and Analytics
- **MRR**: Monthly Recurring Revenue from active subscriptions.
- **ARR**: Annual Recurring Revenue (MRR x 12).
- **Churn Rate**: Percentage of subscription cancellations per period.

#### Operations
- **Idempotency**: Guarantee that repeated operations have the same effect as a single execution.
- **Rate Limiting**: API request restrictions per time period.
- **Retry Logic**: Automatic retry with exponential backoff for failed requests.

#### Other Terms
- **PIX**: Brazilian instant payment system, 24/7.
- **QR Code**: 2D barcode for PIX payments.
- **Webhook**: HTTP callback sent when events occur (e.g., payment completed).
- **SDK**: Software Development Kit providing ready-made integration functions.

---

## Visual Documentation

### Checkout Flow Diagram

```
graph TD
    A[User Initiates Checkout] --> B[Create Checkout Request]
    B --> C[Abacatepay API Processes]
    C --> D[Return Checkout URL]
    D --> E[User Completes Payment]
    E --> F[Webhook Notification]
    F --> G[Application Handles Event]
```

### Webhook Flow Diagram

```
graph TD
    A[Event Occurs in Abacatepay] --> B[Webhook Sent to Endpoint]
    B --> C[Verify Signature]
    C --> D{Valid?}
    D -->|Yes| E[Process Event]
    D -->|No| F[Reject Request]
    E --> G[Respond with 200]
    F --> H[Respond with 401]
```
