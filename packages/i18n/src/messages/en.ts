import type { MessageShape } from "./shape";
import adminApiErrors from "../../messages/en/admin/api-errors.json";
import adminAttributes from "../../messages/en/admin/attributes.json";
import adminAuth from "../../messages/en/admin/auth.json";
import adminBrand from "../../messages/en/admin/brand.json";
import adminCategories from "../../messages/en/admin/categories.json";
import adminChannel from "../../messages/en/admin/channel.json";
import adminCommon from "../../messages/en/admin/common.json";
import adminCustomers from "../../messages/en/admin/customers.json";
import adminDashboard from "../../messages/en/admin/dashboard.json";
import adminDiscounts from "../../messages/en/admin/discounts.json";
import adminDiscountStatus from "../../messages/en/admin/discount-status.json";
import adminDiscountType from "../../messages/en/admin/discount-type.json";
import adminInventory from "../../messages/en/admin/inventory.json";
import adminInvoice from "../../messages/en/admin/invoice.json";
import adminLibrary from "../../messages/en/admin/library.json";
import adminMenus from "../../messages/en/admin/menus.json";
import adminNav from "../../messages/en/admin/nav.json";
import adminOptions from "../../messages/en/admin/options.json";
import adminOrder from "../../messages/en/admin/order.json";
import adminOrders from "../../messages/en/admin/orders.json";
import adminOrderStatus from "../../messages/en/admin/order-status.json";
import adminPayments from "../../messages/en/admin/payments.json";
import adminPaymentStatus from "../../messages/en/admin/payment-status.json";
import adminPhoneOrder from "../../messages/en/admin/phone-order.json";
import adminProductDetails from "../../messages/en/admin/product-details.json";
import adminProductForm from "../../messages/en/admin/product-form.json";
import adminProducts from "../../messages/en/admin/products.json";
import adminProductStatus from "../../messages/en/admin/product-status.json";
import adminReports from "../../messages/en/admin/reports.json";
import adminSettings from "../../messages/en/admin/settings.json";
import adminStockLevel from "../../messages/en/admin/stock-level.json";
import adminStore from "../../messages/en/admin/store.json";
import adminStorefrontPage from "../../messages/en/admin/storefront-page.json";
import adminStorefrontStatus from "../../messages/en/admin/storefront-status.json";
import adminTracking from "../../messages/en/admin/tracking.json";
import adminUnits from "../../messages/en/admin/units.json";
import adminUser from "../../messages/en/admin/user.json";
import adminVariants from "../../messages/en/admin/variants.json";
import adminZones from "../../messages/en/admin/zones.json";
import app from "../../messages/en/app.json";
import command from "../../messages/en/command.json";
import form from "../../messages/en/form.json";
import layout from "../../messages/en/layout.json";
import overlay from "../../messages/en/overlay.json";
import storefrontAccount from "../../messages/en/storefront/account.json";
import storefrontCart from "../../messages/en/storefront/cart.json";
import storefrontCheckout from "../../messages/en/storefront/checkout.json";
import storefrontConsent from "../../messages/en/storefront/consent.json";
import storefrontContactPage from "../../messages/en/storefront/contact-page.json";
import storefrontFilters from "../../messages/en/storefront/filters.json";
import storefrontLogin from "../../messages/en/storefront/login.json";
import storefrontMeta from "../../messages/en/storefront/meta.json";
import storefrontNav from "../../messages/en/storefront/nav.json";
import storefrontOrder from "../../messages/en/storefront/order.json";
import storefrontOrderPage from "../../messages/en/storefront/order-page.json";
import storefrontOrderPayment from "../../messages/en/storefront/order-payment.json";
import storefrontPages from "../../messages/en/storefront/pages.json";
import storefrontPayment from "../../messages/en/storefront/payment.json";
import storefrontPolicies from "../../messages/en/storefront/policies.json";
import storefrontProduct from "../../messages/en/storefront/product.json";
import storefrontSaved from "../../messages/en/storefront/saved.json";
import storefrontShell from "../../messages/en/storefront/shell.json";
import storefrontTrack from "../../messages/en/storefront/track.json";
import storefrontVariant from "../../messages/en/storefront/variant.json";
import table from "../../messages/en/table.json";
import ui from "../../messages/en/ui.json";

/** The English catalog: the source of truth for the message types. The JSON lives in `messages/en`. */
export const en = {
  ...app,
  ui,
  table,
  form,
  layout,
  overlay,
  command,
  storefront: {
    variant: storefrontVariant,
    nav: storefrontNav,
    track: storefrontTrack,
    shell: storefrontShell,
    pages: storefrontPages,
    filters: storefrontFilters,
    cart: storefrontCart,
    order: storefrontOrder,
    saved: storefrontSaved,
    product: storefrontProduct,
    meta: storefrontMeta,
    consent: storefrontConsent,
    contactPage: storefrontContactPage,
    policies: storefrontPolicies,
    checkout: storefrontCheckout,
    payment: storefrontPayment,
    orderPage: storefrontOrderPage,
    orderPayment: storefrontOrderPayment,
    login: storefrontLogin,
    account: storefrontAccount,
  },
  admin: {
    brand: adminBrand,
    nav: adminNav,
    common: adminCommon,
    orderStatus: adminOrderStatus,
    channel: adminChannel,
    paymentStatus: adminPaymentStatus,
    dashboard: adminDashboard,
    productStatus: adminProductStatus,
    products: adminProducts,
    orders: adminOrders,
    order: adminOrder,
    productForm: adminProductForm,
    productDetails: adminProductDetails,
    variants: adminVariants,
    units: adminUnits,
    library: adminLibrary,
    options: adminOptions,
    attributes: adminAttributes,
    apiErrors: adminApiErrors,
    customers: adminCustomers,
    phoneOrder: adminPhoneOrder,
    invoice: adminInvoice,
    stockLevel: adminStockLevel,
    inventory: adminInventory,
    storefrontPage: adminStorefrontPage,
    menus: adminMenus,
    categories: adminCategories,
    discountType: adminDiscountType,
    discountStatus: adminDiscountStatus,
    discounts: adminDiscounts,
    reports: adminReports,
    zones: adminZones,
    tracking: adminTracking,
    storefrontStatus: adminStorefrontStatus,
    store: adminStore,
    settings: adminSettings,
    payments: adminPayments,
    user: adminUser,
    auth: adminAuth,
  },
};

export type Messages = MessageShape<typeof en>;
