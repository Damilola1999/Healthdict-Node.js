require('dotenv').config();

const BASE = 'https://api.paystack.co';

const headers = {
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
  'Content-Type': 'application/json',
}

async function paystack(method, path, body) {
    const res = await fetch(BASE + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!data.status) throw new Error(`${path} : ${data.message}`);
    return data.data;
}

async function createSubaccount(businessName, bankCode, accountNumber) {
    return paystack('POST', '/subaccount', {
        business_name: businessName,
        settlement_bank: bankCode,
        account_number: accountNumber,
        percentage_charge: 0,
    });
}

(async () => {
  // Shows the bank codes if you don't know yours:
  // const banks = await paystack('GET', '/bank?currency=NGN');
  // console.log(banks.map(b => `${b.code} ${b.name}`).join('\n'));

  const sub1 = await createSubaccount(
    process.env.BUSINESS_NAME_1,
    process.env.BANK_CODE_1,
    process.env.ACCOUNT_NUMBER_1
  );
  const sub2 = await createSubaccount(
    process.env.BUSINESS_NAME_2,
    process.env.BANK_CODE_2,
    process.env.ACCOUNT_NUMBER_2
  );


   const split = await paystack('POST', '/split', {
    name: 'Healthdict 60/40 split',
    type: 'percentage',
    currency: 'NGN',
    bearer_type: 'account', // Paystack fees come from your main balance
    subaccounts: [
      { subaccount: sub1.subaccount_code, share: 60 },
      { subaccount: sub2.subaccount_code, share: 40 },
    ],
  });

  console.log('Subaccount 1:', sub1.subaccount_code);
  console.log('Subaccount 2:', sub2.subaccount_code);
  console.log('SPLIT CODE (put this in .env as PAYSTACK_SPLIT_CODE):', split.split_code);
})().catch(err => console.error('Setup failed:', err.message));