import { useState } from 'react';
import { ArrowRight, CheckCircle2, FileCheck2, Lock, ShieldCheck } from 'lucide-react';

interface LandingViewProps {
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
}

const HERO_IMAGE = '/src/assets/images/hero_cloud_security_1798710124621.jpg';
const SECONDARY_IMAGE = '/src/assets/images/id_verify_abstract_1798710123227.jpg';

export function LandingView({ onSignIn, signingIn, authError }: LandingViewProps) {
  const [heroError, setHeroError] = useState(false);
  const [secondaryError, setSecondaryError] = useState(false);

  return (
    <div className="bg-slate-50">
      {/* Split Hero */}
      <section className="max-w-7xl mx-auto px-6 lg:px-10 pt-8 pb-10 lg:pt-12 lg:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-blue-700 mb-3">
              Cloud identity verification
            </p>
            <h1 className="text-4xl lg:text-[52px] font-bold tracking-tight text-slate-900 leading-[1.08]">
              Verify your identity with confidence and clarity
            </h1>
            <p className="mt-5 text-base lg:text-lg text-slate-600 leading-relaxed max-w-[54ch]">
              Sign in securely to upload your government ID as a PDF or image, monitor
              review milestones in real time, and read reviewer remarks in one protected portal.
            </p>

            {authError && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {authError}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <span>{signingIn ? 'Opening sign in...' : 'Continue with Google'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#how-it-works"
                className="text-sm font-medium text-slate-700 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 py-2"
              >
                See how verification works
              </a>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
              <span>New &amp; returning accounts</span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
              <span>PDF, JPG, PNG &amp; WEBP up to 8 MB</span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
              <span>Verified file integrity checks</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] lg:min-h-[390px] rounded-xl overflow-hidden border border-slate-200 bg-white">
              {!heroError ? (
                <img
                  src={HERO_IMAGE}
                  alt="Identity verification analyst reviewing a submitted document in a bright blue-and-white security office"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-white to-slate-100 p-8 text-center">
                  <ShieldCheck className="h-12 w-12 text-blue-700 mb-3" aria-hidden="true" />
                  <p className="text-base font-semibold text-slate-900">Protected Review Workspace</p>
                  <p className="mt-1 text-sm text-slate-600">Encrypted upload and role-based access controls.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Process Strip */}
      <section
        id="how-it-works"
        className="border-y border-slate-200 bg-white py-12 lg:py-16"
      >
        <div className="max-w-7xl mx-auto px-6 lg:px-10">
          <div className="max-w-2xl">
            <h2 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">
              Three straightforward steps from upload to decision
            </h2>
            <p className="mt-2 text-sm lg:text-base text-slate-600 leading-relaxed">
              Every submission is validated against real file signatures, assigned a tracking reference, and kept strictly private.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="pt-5 border-t border-slate-200">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>01. Sign in securely</span>
              </div>
              <h3 className="mt-3 text-lg font-semibold text-slate-900">
                Verified Google account access
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Your account is protected with verified identity tokens so only you and authorized reviewers can open your documents.
              </p>
            </div>

            <div className="pt-5 border-t border-slate-200">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <FileCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>02. Upload your ID safely</span>
              </div>
              <h3 className="mt-3 text-lg font-semibold text-slate-900">
                Automatic format and safety screening
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Files are inspected by byte signature, stripped of unsafe filenames, and scanned to reject active PDF scripts before private storage.
              </p>
            </div>

            <div className="pt-5 border-t border-slate-200">
              <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>03. Track every update</span>
              </div>
              <h3 className="mt-3 text-lg font-semibold text-slate-900">
                Live status and reviewer remarks
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Follow your request from Pending to Under Review, Approved, or Rejected with timestamps and clear notes from the admin team.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Security Architecture Band */}
      <section id="security" className="max-w-7xl mx-auto px-6 lg:px-10 py-14 lg:py-18">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="h-full min-h-[240px] rounded-xl overflow-hidden border border-slate-200 bg-white">
              {!secondaryError ? (
                <img
                  src={SECONDARY_IMAGE}
                  alt="Frosted translucent identity card resting beside geometric blue glass layers"
                  referrerPolicy="no-referrer"
                  onError={() => setSecondaryError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[240px] flex items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50">
                  <Lock className="h-10 w-10 text-blue-700" aria-hidden="true" />
                </div>
              )}
            </div>
          </div>
          <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col justify-center">
            <h2 className="text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900">
              Built to safeguard sensitive documents
            </h2>
            <p className="mt-3 text-sm lg:text-base text-slate-600 leading-relaxed">
              Uploaded files never sit in a public web folder. Access is verified on every download request using short-lived authentication tokens.
            </p>
            <dl className="mt-6 divide-y divide-slate-200 border-y border-slate-200 text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-slate-900">Accepted formats</dt>
                <dd className="text-slate-600 font-mono text-xs self-center">PDF · JPG · PNG · WEBP</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-slate-900">File size limit</dt>
                <dd className="text-slate-600 font-mono text-xs self-center tabular-nums">8.00 MB maximum</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-slate-900">Role separation</dt>
                <dd className="text-slate-600 text-right">Owner-only reads and verified admin review</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="font-medium text-slate-900">Audit trail</dt>
                <dd className="text-slate-600 text-right">Immutable timestamped history per request</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}
