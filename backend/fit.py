from resume_parser import match_resume, overall_score, parse_job_description, parse_resume

MAX_JD_CHARS = 6000
MIN_JD_CHARS = 80
BUSY = {"error": "The AI is busy right now. Please try again in a moment."}

with open("profile.md", encoding="utf-8") as f:
    PROFILE_TEXT = f.read()

_profile_resume = None


def get_profile_resume():
    """Parse Sidhant's profile once and reuse it (saves an API call per request)."""
    global _profile_resume
    if _profile_resume is None:
        _profile_resume = parse_resume(PROFILE_TEXT)
    return _profile_resume


def in_profile(skill):
    return skill.strip().lower() in PROFILE_TEXT.lower()


def label_for(score):
    if score >= 70:
        return "Strong match"
    if score >= 50:
        return "Partial match"
    return "Weak match"


def check_fit(jd_text):
    jd_text = (jd_text or "").strip()[:MAX_JD_CHARS]
    if len(jd_text) < MIN_JD_CHARS:
        return {"error": "Please paste the full job description."}

    job = parse_job_description(jd_text)
    resume = get_profile_resume()
    if job is None or resume is None:
        return BUSY

    result = match_resume(job, resume)
    if result is None:
        return BUSY

    # Grounding check: a skill counts as "matching" only if it is written in the profile
    verified = [s for s in result.matching_skills if in_profile(s)]
    dropped = [s for s in result.matching_skills if not in_profile(s)]
    result.matching_skills = verified
    result.missing_skills = result.missing_skills + dropped

    score = overall_score(result)
    return {
        "role": job.role,
        "score": score,
        "label": label_for(score),
        "matching_skills": result.matching_skills,
        "missing_skills": result.missing_skills,
        "strengths": result.strengths,
        "gaps": result.gaps,
        "experience_requirement_met": result.experience_requirement_met,
    }