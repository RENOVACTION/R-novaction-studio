import { memo, useState } from "react";

const OVERLAY_STYLE = {
    position: "fixed",
    inset: 0,
    zIndex: 9600,
    background: "rgba(0,0,0,0.55)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px"
};

const PANEL_STYLE = {
    background: "#fff",
    borderRadius: "14px",
    maxWidth: "720px",
    width: "100%",
    maxHeight: "85vh",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 8px 40px rgba(0,0,0,0.22)",
    fontFamily: '"Segoe UI", system-ui, sans-serif'
};

const HEADER_STYLE = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "18px 24px",
    borderBottom: "1px solid #e8e0d4",
    flexShrink: 0
};

const TITLE_STYLE = {
    fontSize: "18px",
    fontWeight: 700,
    color: "#3d3427",
    margin: 0
};

const CLOSE_STYLE = {
    background: "none",
    border: "none",
    fontSize: "22px",
    cursor: "pointer",
    color: "#7a6e5f",
    padding: "4px 8px",
    borderRadius: "6px",
    lineHeight: 1
};

const BODY_STYLE = {
    padding: "24px",
    overflowY: "auto",
    fontSize: "14px",
    lineHeight: 1.7,
    color: "#4a4035"
};

const H2 = { fontSize: "15px", fontWeight: 700, color: "#3d3427", margin: "20px 0 8px" };
const H3 = { fontSize: "14px", fontWeight: 600, color: "#5a4f42", margin: "16px 0 6px" };
const P = { margin: "0 0 10px" };
const UL = { margin: "0 0 10px", paddingLeft: "20px" };

/* ── Privacy Policy ── */

function PrivacyPolicyContent({ lang }) {
    if (lang === "en") {
        return (
            <div>
                <p style={P}><strong>Last updated:</strong> April 20, 2026</p>
                <p style={P}>Rénovaction Studio (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) operates the Rénovaction Studio web application. This Privacy Policy explains how we collect, use, disclose, and protect your personal information when you use our service.</p>

                <h2 style={H2}>1. Information We Collect</h2>
                <h3 style={H3}>Account information</h3>
                <p style={P}>When you create an account, we collect your email address, phone number, city, and renovation type preference.</p>
                <h3 style={H3}>Photos and project data</h3>
                <p style={P}>When you use our design features, you may upload photographs of rooms. These photos are processed by third-party AI services (see Section 4) and stored as part of your project data.</p>
                <h3 style={H3}>Payment information</h3>
                <p style={P}>Payment processing is handled entirely by Stripe, Inc. We do not store credit card numbers, CVVs, or banking details on our servers. We receive only a transaction confirmation and the purchased credit amount.</p>
                <h3 style={H3}>Usage data</h3>
                <p style={P}>We collect anonymized usage statistics such as features used, generation counts, and session duration to improve the application.</p>

                <h2 style={H2}>2. How We Use Your Information</h2>
                <ul style={UL}>
                    <li>To provide and maintain the service (design generation, cost estimation, dossier creation)</li>
                    <li>To process credit purchases and manage your account</li>
                    <li>To improve our AI models and estimation accuracy</li>
                    <li>To communicate service updates or respond to support requests</li>
                </ul>

                <h2 style={H2}>3. Data Storage and Security</h2>
                <p style={P}>Account data is stored on Supabase (hosted in North America). We use industry-standard encryption for data in transit (TLS) and at rest. Project data and generated images are stored securely in your user account.</p>

                <h2 style={H2}>4. Third-Party Services and Cross-Border Transfers</h2>
                <p style={P}>To provide our AI design features, your uploaded photos are transmitted to the following third-party services, which may process data outside of Canada:</p>
                <ul style={UL}>
                    <li><strong>Replicate, Inc.</strong> (San Francisco, USA) — AI image generation</li>
                    <li><strong>OpenAI / Anthropic</strong> (USA) — AI text analysis for cost estimation</li>
                    <li><strong>Stripe, Inc.</strong> (USA) — Payment processing</li>
                    <li><strong>Supabase, Inc.</strong> (USA) — Authentication and database</li>
                </ul>
                <p style={P}>By using the service, you consent to the transfer of your data to these providers in accordance with their respective privacy policies. Under Quebec&apos;s Law 25 (Act respecting the protection of personal information in the private sector), we are required to inform you that your personal information may be communicated outside of Quebec for processing.</p>

                <h2 style={H2}>5. Data Retention</h2>
                <p style={P}>We retain your account and project data for as long as your account is active. You may request deletion of your account and all associated data at any time by contacting us.</p>

                <h2 style={H2}>6. Your Rights</h2>
                <p style={P}>Under Canadian privacy law (PIPEDA) and Quebec&apos;s Law 25, you have the right to:</p>
                <ul style={UL}>
                    <li>Access your personal information</li>
                    <li>Request correction of inaccurate data</li>
                    <li>Request deletion of your data</li>
                    <li>Withdraw consent to data processing</li>
                    <li>File a complaint with the Commission d&apos;accès à l&apos;information du Québec</li>
                </ul>

                <h2 style={H2}>7. Cookies</h2>
                <p style={P}>We use essential cookies for authentication and session management. We do not use advertising or tracking cookies.</p>

                <h2 style={H2}>8. Changes to This Policy</h2>
                <p style={P}>We may update this Privacy Policy from time to time. Changes will be posted on this page with an updated revision date.</p>

                <h2 style={H2}>9. Contact</h2>
                <p style={P}>For privacy inquiries or data requests, contact us at: <strong>privacy@renovactionstudio.com</strong></p>
            </div>
        );
    }

    return (
        <div>
            <p style={P}><strong>Dernière mise à jour :</strong> 20 avril 2026</p>
            <p style={P}>Rénovaction Studio (« nous », « notre ») exploite l&apos;application web Rénovaction Studio. Cette Politique de confidentialité explique comment nous recueillons, utilisons, divulguons et protégeons vos renseignements personnels lorsque vous utilisez notre service.</p>

            <h2 style={H2}>1. Renseignements recueillis</h2>
            <h3 style={H3}>Informations de compte</h3>
            <p style={P}>Lors de la création de votre compte, nous recueillons votre adresse courriel, numéro de téléphone, ville et type de rénovation envisagée.</p>
            <h3 style={H3}>Photos et données de projet</h3>
            <p style={P}>Lorsque vous utilisez nos fonctions de design, vous pouvez téléverser des photographies de pièces. Ces photos sont traitées par des services d&apos;intelligence artificielle tiers (voir section 4) et conservées dans vos données de projet.</p>
            <h3 style={H3}>Informations de paiement</h3>
            <p style={P}>Le traitement des paiements est entièrement géré par Stripe, Inc. Nous ne stockons aucun numéro de carte de crédit, CVV ou coordonnées bancaires sur nos serveurs. Nous recevons uniquement une confirmation de transaction et le montant de crédits achetés.</p>
            <h3 style={H3}>Données d&apos;utilisation</h3>
            <p style={P}>Nous recueillons des statistiques d&apos;utilisation anonymisées (fonctionnalités utilisées, nombre de générations, durée de session) afin d&apos;améliorer l&apos;application.</p>

            <h2 style={H2}>2. Utilisation de vos renseignements</h2>
            <ul style={UL}>
                <li>Fournir et maintenir le service (génération de designs, estimation de coûts, création de dossiers)</li>
                <li>Traiter les achats de crédits et gérer votre compte</li>
                <li>Améliorer nos modèles d&apos;IA et la précision de nos estimations</li>
                <li>Communiquer des mises à jour du service ou répondre à vos demandes de support</li>
            </ul>

            <h2 style={H2}>3. Stockage et sécurité des données</h2>
            <p style={P}>Les données de compte sont stockées sur Supabase (hébergé en Amérique du Nord). Nous utilisons le chiffrement standard de l&apos;industrie pour les données en transit (TLS) et au repos. Les données de projet et les images générées sont stockées de manière sécurisée dans votre compte utilisateur.</p>

            <h2 style={H2}>4. Services tiers et transferts transfrontaliers</h2>
            <p style={P}>Pour fournir nos fonctionnalités de design par IA, vos photos téléversées sont transmises aux services tiers suivants, qui peuvent traiter les données à l&apos;extérieur du Canada :</p>
            <ul style={UL}>
                <li><strong>Replicate, Inc.</strong> (San Francisco, É.-U.) — Génération d&apos;images par IA</li>
                <li><strong>OpenAI / Anthropic</strong> (É.-U.) — Analyse textuelle par IA pour l&apos;estimation des coûts</li>
                <li><strong>Stripe, Inc.</strong> (É.-U.) — Traitement des paiements</li>
                <li><strong>Supabase, Inc.</strong> (É.-U.) — Authentification et base de données</li>
            </ul>
            <p style={P}>En utilisant le service, vous consentez au transfert de vos données à ces fournisseurs conformément à leurs politiques de confidentialité respectives. Conformément à la Loi 25 du Québec (Loi sur la protection des renseignements personnels dans le secteur privé), nous sommes tenus de vous informer que vos renseignements personnels peuvent être communiqués à l&apos;extérieur du Québec aux fins de traitement.</p>

            <h2 style={H2}>5. Conservation des données</h2>
            <p style={P}>Nous conservons vos données de compte et de projet tant que votre compte est actif. Vous pouvez demander la suppression de votre compte et de toutes les données associées à tout moment en nous contactant.</p>

            <h2 style={H2}>6. Vos droits</h2>
            <p style={P}>En vertu de la loi canadienne sur la vie privée (LPRPDE) et de la Loi 25 du Québec, vous avez le droit de :</p>
            <ul style={UL}>
                <li>Accéder à vos renseignements personnels</li>
                <li>Demander la correction de données inexactes</li>
                <li>Demander la suppression de vos données</li>
                <li>Retirer votre consentement au traitement des données</li>
                <li>Déposer une plainte auprès de la Commission d&apos;accès à l&apos;information du Québec</li>
            </ul>

            <h2 style={H2}>7. Témoins (cookies)</h2>
            <p style={P}>Nous utilisons des témoins essentiels pour l&apos;authentification et la gestion de session. Nous n&apos;utilisons pas de témoins publicitaires ou de suivi.</p>

            <h2 style={H2}>8. Modifications à cette politique</h2>
            <p style={P}>Nous pouvons mettre à jour cette Politique de confidentialité périodiquement. Les modifications seront publiées sur cette page avec une date de révision mise à jour.</p>

            <h2 style={H2}>9. Contact</h2>
            <p style={P}>Pour toute question relative à la vie privée ou demande concernant vos données, contactez-nous à : <strong>privacy@renovactionstudio.com</strong></p>
        </div>
    );
}

/* ── Terms of Service ── */

function TermsOfServiceContent({ lang }) {
    if (lang === "en") {
        return (
            <div>
                <p style={P}><strong>Last updated:</strong> April 20, 2026</p>
                <p style={P}>These Terms of Service (&quot;Terms&quot;) govern your use of the Rénovaction Studio web application (&quot;the Service&quot;) operated by Rénovaction Studio (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;). By creating an account or using the Service, you agree to these Terms.</p>

                <h2 style={H2}>1. Description of the Service</h2>
                <p style={P}>Rénovaction Studio is an AI-powered renovation planning tool that assists homeowners with room design visualization, cost estimation, rebate identification, and project documentation. The Service is an informational planning aid and does not replace professional advice.</p>

                <h2 style={H2}>2. Account and Eligibility</h2>
                <ul style={UL}>
                    <li>You must be at least 18 years old to use the Service.</li>
                    <li>You are responsible for maintaining the confidentiality of your account credentials.</li>
                    <li>You agree to provide accurate information when creating your account.</li>
                </ul>

                <h2 style={H2}>3. Credits and Payments</h2>
                <ul style={UL}>
                    <li>The Service operates on a credit system. Credits are consumed when generating AI designs and analyses.</li>
                    <li>Credit purchases are processed by Stripe. All prices are in Canadian dollars (CAD) and include applicable taxes.</li>
                    <li>Credits are non-refundable once purchased, except as required by applicable consumer protection law.</li>
                    <li>We reserve the right to modify credit pricing with reasonable notice.</li>
                    <li>Unused credits do not expire while your account remains active.</li>
                </ul>

                <h2 style={H2}>4. Estimates and Cost Information — Disclaimer</h2>
                <p style={P}><strong>THE COST ESTIMATES, BUDGET RANGES, AND FINANCIAL INFORMATION PROVIDED BY THE SERVICE ARE FOR INFORMATIONAL AND PLANNING PURPOSES ONLY.</strong> They do not constitute professional quotes, formal bids, or binding estimates.</p>
                <ul style={UL}>
                    <li>Estimates are generated using AI models, published benchmarks, and regional data. They may not reflect actual project costs.</li>
                    <li>Actual renovation costs depend on site conditions, contractor availability, material prices at time of purchase, and many other factors that cannot be fully assessed through a software tool.</li>
                    <li>You should always obtain written quotes from licensed contractors before committing to a renovation project.</li>
                    <li>We are not liable for any financial loss arising from reliance on estimates provided by the Service.</li>
                </ul>

                <h2 style={H2}>5. AI-Generated Content</h2>
                <ul style={UL}>
                    <li>Design images are generated by artificial intelligence and are not photographs of real spaces.</li>
                    <li>AI-generated designs are approximate visualizations and may not be architecturally accurate or structurally feasible.</li>
                    <li>You may use AI-generated images for personal planning purposes. You may not represent them as photographs of completed work.</li>
                </ul>

                <h2 style={H2}>6. User Content</h2>
                <ul style={UL}>
                    <li>You retain ownership of photos and content you upload to the Service.</li>
                    <li>By uploading content, you grant us a limited license to process it through our AI services for the purpose of delivering the Service.</li>
                    <li>You confirm that you have the right to upload any content you provide.</li>
                </ul>

                <h2 style={H2}>7. Prohibited Uses</h2>
                <p style={P}>You may not use the Service to:</p>
                <ul style={UL}>
                    <li>Generate content that is illegal, defamatory, or infringes on third-party rights</li>
                    <li>Attempt to reverse-engineer, scrape, or extract the underlying AI models or data</li>
                    <li>Resell or redistribute the Service without authorization</li>
                    <li>Create accounts using false information or automated tools</li>
                </ul>

                <h2 style={H2}>8. Limitation of Liability</h2>
                <p style={P}>To the maximum extent permitted by law, Rénovaction Studio shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of the Service, including but not limited to renovation cost overruns, project delays, or inaccurate estimates.</p>

                <h2 style={H2}>9. Service Availability</h2>
                <p style={P}>We strive to maintain continuous availability but do not guarantee uninterrupted access. The Service may be temporarily unavailable for maintenance or due to factors beyond our control.</p>

                <h2 style={H2}>10. Modifications to Terms</h2>
                <p style={P}>We may update these Terms from time to time. Continued use of the Service after changes are posted constitutes acceptance of the revised Terms.</p>

                <h2 style={H2}>11. Governing Law</h2>
                <p style={P}>These Terms are governed by the laws of the Province of Quebec and the federal laws of Canada applicable therein.</p>

                <h2 style={H2}>12. Contact</h2>
                <p style={P}>For questions about these Terms, contact us at: <strong>legal@renovactionstudio.com</strong></p>
            </div>
        );
    }

    return (
        <div>
            <p style={P}><strong>Dernière mise à jour :</strong> 20 avril 2026</p>
            <p style={P}>Les présentes Conditions d&apos;utilisation (« Conditions ») régissent votre utilisation de l&apos;application web Rénovaction Studio (« le Service ») exploitée par Rénovaction Studio (« nous », « notre »). En créant un compte ou en utilisant le Service, vous acceptez ces Conditions.</p>

            <h2 style={H2}>1. Description du Service</h2>
            <p style={P}>Rénovaction Studio est un outil de planification de rénovation alimenté par l&apos;intelligence artificielle qui aide les propriétaires à visualiser le design de pièces, estimer les coûts, identifier les subventions applicables et constituer un dossier de projet. Le Service est un outil d&apos;aide à la planification et ne remplace pas les conseils professionnels.</p>

            <h2 style={H2}>2. Compte et admissibilité</h2>
            <ul style={UL}>
                <li>Vous devez avoir au moins 18 ans pour utiliser le Service.</li>
                <li>Vous êtes responsable de la confidentialité de vos identifiants de compte.</li>
                <li>Vous acceptez de fournir des informations exactes lors de la création de votre compte.</li>
            </ul>

            <h2 style={H2}>3. Crédits et paiements</h2>
            <ul style={UL}>
                <li>Le Service fonctionne sur un système de crédits. Les crédits sont consommés lors de la génération de designs et d&apos;analyses par IA.</li>
                <li>Les achats de crédits sont traités par Stripe. Tous les prix sont en dollars canadiens (CAD) et incluent les taxes applicables.</li>
                <li>Les crédits ne sont pas remboursables une fois achetés, sauf dans les cas prévus par la loi applicable en matière de protection du consommateur.</li>
                <li>Nous nous réservons le droit de modifier les tarifs des crédits moyennant un préavis raisonnable.</li>
                <li>Les crédits non utilisés n&apos;expirent pas tant que votre compte reste actif.</li>
            </ul>

            <h2 style={H2}>4. Estimations et informations financières — Avertissement</h2>
            <p style={P}><strong>LES ESTIMATIONS DE COÛTS, FOURCHETTES BUDGÉTAIRES ET INFORMATIONS FINANCIÈRES FOURNIES PAR LE SERVICE SONT À TITRE INFORMATIF ET DE PLANIFICATION UNIQUEMENT.</strong> Elles ne constituent pas des soumissions professionnelles, des offres formelles ou des estimés exécutoires.</p>
            <ul style={UL}>
                <li>Les estimations sont générées à l&apos;aide de modèles d&apos;IA, de données de référence publiées et de données régionales. Elles peuvent ne pas refléter les coûts réels d&apos;un projet.</li>
                <li>Les coûts réels de rénovation dépendent des conditions du site, de la disponibilité des entrepreneurs, des prix des matériaux au moment de l&apos;achat et de nombreux autres facteurs qui ne peuvent être pleinement évalués par un outil logiciel.</li>
                <li>Vous devriez toujours obtenir des soumissions écrites d&apos;entrepreneurs licenciés avant de vous engager dans un projet de rénovation.</li>
                <li>Nous ne sommes pas responsables de toute perte financière découlant de la confiance accordée aux estimations fournies par le Service.</li>
            </ul>

            <h2 style={H2}>5. Contenu généré par l&apos;IA</h2>
            <ul style={UL}>
                <li>Les images de design sont générées par intelligence artificielle et ne sont pas des photographies d&apos;espaces réels.</li>
                <li>Les designs générés par l&apos;IA sont des visualisations approximatives et peuvent ne pas être architecturalement précis ou structurellement réalisables.</li>
                <li>Vous pouvez utiliser les images générées par l&apos;IA à des fins de planification personnelle. Vous ne pouvez pas les présenter comme des photographies de travaux réalisés.</li>
            </ul>

            <h2 style={H2}>6. Contenu de l&apos;utilisateur</h2>
            <ul style={UL}>
                <li>Vous conservez la propriété des photos et du contenu que vous téléversez sur le Service.</li>
                <li>En téléversant du contenu, vous nous accordez une licence limitée pour le traiter via nos services d&apos;IA aux fins de la prestation du Service.</li>
                <li>Vous confirmez que vous avez le droit de téléverser tout contenu que vous fournissez.</li>
            </ul>

            <h2 style={H2}>7. Utilisations interdites</h2>
            <p style={P}>Vous ne pouvez pas utiliser le Service pour :</p>
            <ul style={UL}>
                <li>Générer du contenu illégal, diffamatoire ou portant atteinte aux droits de tiers</li>
                <li>Tenter de procéder à l&apos;ingénierie inverse, extraire ou récupérer les modèles d&apos;IA ou les données sous-jacents</li>
                <li>Revendre ou redistribuer le Service sans autorisation</li>
                <li>Créer des comptes en utilisant de fausses informations ou des outils automatisés</li>
            </ul>

            <h2 style={H2}>8. Limitation de responsabilité</h2>
            <p style={P}>Dans toute la mesure permise par la loi, Rénovaction Studio ne peut être tenu responsable de tout dommage indirect, accessoire, spécial ou consécutif découlant de votre utilisation du Service, incluant mais sans s&apos;y limiter les dépassements de coûts de rénovation, les retards de projet ou les estimations inexactes.</p>

            <h2 style={H2}>9. Disponibilité du Service</h2>
            <p style={P}>Nous nous efforçons de maintenir une disponibilité continue, mais ne garantissons pas un accès ininterrompu. Le Service peut être temporairement indisponible pour des raisons de maintenance ou en raison de facteurs indépendants de notre volonté.</p>

            <h2 style={H2}>10. Modifications aux Conditions</h2>
            <p style={P}>Nous pouvons mettre à jour ces Conditions périodiquement. L&apos;utilisation continue du Service après la publication des modifications constitue l&apos;acceptation des Conditions révisées.</p>

            <h2 style={H2}>11. Loi applicable</h2>
            <p style={P}>Les présentes Conditions sont régies par les lois de la province de Québec et les lois fédérales du Canada qui y sont applicables.</p>

            <h2 style={H2}>12. Contact</h2>
            <p style={P}>Pour toute question concernant ces Conditions, contactez-nous à : <strong>legal@renovactionstudio.com</strong></p>
        </div>
    );
}

/* ── Modal wrapper ── */

function LegalModal({ page, lang, onClose }) {
    if (!page) return null;

    const title = page === "privacy"
        ? (lang === "en" ? "Privacy Policy" : "Politique de confidentialité")
        : (lang === "en" ? "Terms of Service" : "Conditions d'utilisation");

    return (
        <div style={OVERLAY_STYLE} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div style={PANEL_STYLE} role="dialog" aria-label={title}>
                <div style={HEADER_STYLE}>
                    <h2 style={TITLE_STYLE}>{title}</h2>
                    <button style={CLOSE_STYLE} onClick={onClose} type="button" aria-label="Close">✕</button>
                </div>
                <div style={BODY_STYLE}>
                    {page === "privacy" ? <PrivacyPolicyContent lang={lang} /> : <TermsOfServiceContent lang={lang} />}
                </div>
            </div>
        </div>
    );
}

/* ── Inline footer links ── */

const LEGAL_FOOTER_STYLE = {
    display: "flex",
    justifyContent: "center",
    gap: "16px",
    padding: "12px 0 4px",
    fontSize: "12px"
};

const LEGAL_LINK_STYLE = {
    background: "none",
    border: "none",
    color: "#9a8e7f",
    cursor: "pointer",
    fontSize: "12px",
    textDecoration: "underline",
    padding: 0
};

function LegalFooterLinks({ lang, onOpenPage }) {
    return (
        <div style={LEGAL_FOOTER_STYLE}>
            <button style={LEGAL_LINK_STYLE} onClick={() => onOpenPage("privacy")} type="button">
                {lang === "en" ? "Privacy Policy" : "Politique de confidentialité"}
            </button>
            <span style={{ color: "#c4b9a8" }}>·</span>
            <button style={LEGAL_LINK_STYLE} onClick={() => onOpenPage("terms")} type="button">
                {lang === "en" ? "Terms of Service" : "Conditions d'utilisation"}
            </button>
            <span style={{ color: "#c4b9a8" }}>·</span>
            <span style={{ color: "#9a8e7f" }}>© 2026 Rénovaction Studio</span>
        </div>
    );
}

export { LegalModal, LegalFooterLinks };
export default memo(LegalModal);
