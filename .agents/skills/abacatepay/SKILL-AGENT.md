---
name: abacatepay-agent
description: Standalone skill for interacting with the AbacatePay API directly — list customers, create checkouts, check balance, query MRR, manage coupons, payouts, and more. Agent mode only, no integration code.
metadata:
  tags: abacatepay, payments, pix, subscriptions, webhooks, checkout, agent, api
---

## When to use

When the user wants to **perform actions directly** — list customers, create checkouts, check balance, query MRR, etc. Execute the API via `curl` in the terminal.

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

## Tools Reference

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
