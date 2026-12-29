# YSCMT Caller — voice provider due diligence (29 December 2026)

This is a research note only. No provider has been selected, contracted, or configured. No credentials have been requested or stored.

## Product requirement
The intended service is app-originated international calling from users outside Nigeria to Nigerian mobile numbers (+234), with a proposed customer price target of NGN 13.75/minute including VAT. That customer price is a target supplied by the product owner, not a verified cost or a promise that the service can currently be delivered at that price.

## Initial provider evidence

### Twilio
- Official Nigeria voice pricing page currently lists outbound Nigeria mobile at USD 0.2349/minute and Nigeria local at USD 0.2303/minute.
- Twilio also lists browser/app SDK pricing separately; that is not the same as the PSTN termination charge.
- The public page says it can terminate voice to nearly 200 locales, but the exact route, carrier quality, CLI rules and commercial eligibility for this specific business/use case still need written confirmation.
- Source: https://www.twilio.com/en-us/voice/pricing/ng
- Coverage overview: https://www.twilio.com/en-us/voice/coverage

### Vonage
- Vonage's Nigeria-specific support page says international numbers are supported for calls to Nigeria and describes caller-ID rules.
- This is useful evidence of destination support, but it does not by itself confirm YSCMT's account eligibility, per-minute Nigeria mobile price, route quality, or the exact outbound app-to-PSTN flow.
- Source: https://api.support.vonage.com/hc/en-us/articles/20115841170716-Nigeria-Voice-Features-and-Restrictions
- Public pricing page: https://www.vonage.com/communications-apis/voice/pricing/

### Telnyx
- Telnyx advertises a low Voice API platform fee, but explicitly bills SIP trunking/carrier termination separately and says destination rates vary.
- The headline API fee must not be mistaken for the full cost of a call to a Nigerian mobile network.
- Nigeria-specific route availability, rate, account eligibility and local regulatory handling remain unverified.
- Source: https://telnyx.com/pricing/voice-api

## Regulatory and operational gate
- The Nigerian Communications Commission (NCC) publishes guidelines for international gateway access and VoIP. Its published guidance says private companies should subscribe to licensed operators for relevant international voice carriage, and NCC interconnectivity guidance says international inbound traffic is to be terminated by a licensed international gateway operator.
- YSCMT must obtain written confirmation from the chosen provider that the provider and its Nigerian terminating partners handle the required licensed gateway/interconnect obligations for this traffic. YSCMT must not attempt to bypass Nigerian international gateways or disguise caller identity.
- Sources:
  - https://www.ncc.gov.ng/sites/default/files/2024-11/Documents/Legal-Guidelines_International_Gateway_Access_and_VoIP.pdf
  - https://www.ncc.gov.ng/sites/default/files/2024-10/Legal-Guidelines_Technical_Standards_on_Interconnectivity.pdf

## Questions to obtain in writing from each provider
1. Can a business registered in Morocco (and/or Nigeria, if applicable) originate calls from its mobile/web app to MTN, Airtel, Globacom and 9mobile in Nigeria?
2. What is the complete per-minute termination price for each Nigerian mobile network, in USD and any available NGN quote? Include minimum billing increment, setup fees, taxes, surcharges and volume tiers.
3. Which licensed Nigerian gateway/terminating carriers carry the traffic? Confirm compliance with NCC requirements.
4. What caller ID can be displayed? What proof of number ownership and business KYC are required?
5. Are outbound calls from WebRTC/mobile SDK supported, and is a separate PSTN/SIP trunk charge added?
6. What are the fraud controls, rate limits, concurrent-call limits, support SLA and service-credit terms?
7. Can we run a sandbox test to Nigerian test destinations before any customer billing?
8. What data is logged/recorded, where is it stored, and what retention/deletion controls are available?

## Pricing feasibility rule
Do not advertise or activate NGN 13.75/min until a complete landed-cost model has been built:
- Provider termination cost by destination network
- FX conversion and settlement costs
- VAT and other applicable taxes
- Payment processing fees
- Fraud, failed-call and refund allowance
- Customer support and operating costs
- A sustainable margin

If the verified landed cost is higher than the target, return to the product owner with evidence and a revised rate. Do not silently change the advertised price.

## Safe next steps
- Request written quotes and compliance confirmations from at least two providers.
- Do not create a paid account, accept a contract, store credentials, or configure live call routing without the owner's explicit approval.
- Keep calling disabled in the app until provider acceptance, rate validation, compliance review, security testing and operational monitoring are complete.
